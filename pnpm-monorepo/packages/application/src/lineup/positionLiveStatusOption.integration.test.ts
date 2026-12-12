import { prisma } from "@sam-monorepo/database";
import { EventSource } from "@sam-monorepo/database/client";
import {
  AuditEventType,
  EventContainerKind,
  PastePlacement,
  type EventContainerColumns,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import { eventAccessData } from "../../test/accessData.js";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { createEventTemplateFromEvent } from "../eventTemplates/createEventTemplateFromEvent.js";
import { createEvent, createEventInputSchema } from "../events/createEvent.js";
import { EventVisibilityType } from "../events/eventOutput.js";
import { copyEventLineup } from "./copyEventLineup.js";
import {
  createLineupPosition,
  createLineupPositionInputSchema,
} from "./createLineupPosition.js";
import { pasteLineupPosition } from "./pasteLineupPosition.js";
import { updateEventPositionInputSchema } from "./updateEventPosition.js";
import { updateLineupPosition } from "./updateLineupPosition.js";

const HOUR_IN_MILLISECONDS = 60 * 60 * 1000;

const createOrganizer = async () => {
  const citizen = await prisma.citizen.create({
    data: { handle: "organizer" },
    select: { id: true, handle: true },
  });

  return createTestActor({
    userId: `user-${citizen.id}`,
    citizen,
    permissionStrings: ["event;read", "event;create", "ship;read"],
  });
};

const createAppEvent = (organizerId: string) =>
  prisma.event.create({
    data: {
      source: EventSource.APP,
      name: "Einsatz",
      startTime: new Date(TEST_NOW.getTime() + HOUR_IN_MILLISECONDS),
      ...eventAccessData({ ownerId: organizerId }),
      lineupEnabled: true,
    },
    select: { id: true },
  });

/** Through the schema, like the server action and the MCP tool */
const parseNewPosition = (
  containerKind: EventContainerKind,
  containerId: string,
  fields: { name: string; parent_position_id?: string } & Record<
    string,
    unknown
  >,
) =>
  createLineupPositionInputSchema.parse({
    container_kind: containerKind,
    container_id: containerId,
    ...fields,
  });

/** The option of each position by name. Copies have the same name. */
const findShowLiveStatus = async (columns: EventContainerColumns) =>
  (
    await prisma.eventPosition.findMany({
      where: columns,
      select: { name: true, showLiveStatus: true },
    })
  ).toSorted((first, second) => first.name.localeCompare(second.name));

beforeEach(async () => {
  await truncateAllTables();
});

test("a new position shows the Live-Status, and an update writes the option with the audit event", async () => {
  const actor = await createOrganizer();
  const event = await createAppEvent(actor.citizen!.id);
  const { context, auditEvents } = createTestApplicationContext();

  const { position_id: positionId } = await createLineupPosition(
    context,
    actor,
    parseNewPosition(EventContainerKind.Event, event.id, { name: "Pilot" }),
  );
  expect(
    await prisma.eventPosition.findUniqueOrThrow({
      where: { id: positionId },
      select: { showLiveStatus: true },
    }),
  ).toEqual({ showLiveStatus: true });

  await updateLineupPosition(
    context,
    actor,
    updateEventPositionInputSchema.parse({
      position_id: positionId,
      show_live_status: false,
    }),
  );
  // A change without the option keeps it
  await updateLineupPosition(
    context,
    actor,
    updateEventPositionInputSchema.parse({
      position_id: positionId,
      name: "Kapitän",
    }),
  );

  expect(
    await prisma.eventPosition.findUniqueOrThrow({
      where: { id: positionId },
      select: { name: true, showLiveStatus: true },
    }),
  ).toEqual({ name: "Kapitän", showLiveStatus: false });
  expect(
    auditEvents
      .filter(({ type }) => type === AuditEventType.EVENT_POSITION_UPDATED_V3)
      .map(({ data }) => data),
  ).toEqual([
    expect.objectContaining({
      eventId: event.id,
      positionId,
      previousShowLiveStatus: true,
      newShowLiveStatus: false,
    }),
    expect.objectContaining({
      newName: "Kapitän",
      previousShowLiveStatus: false,
      newShowLiveStatus: false,
    }),
  ]);
});

test("each copy of a lineup keeps the option of each position, and the children do not inherit it", async () => {
  const actor = await createOrganizer();
  const sourceEvent = await createAppEvent(actor.citizen!.id);
  const { context, auditEvents } = createTestApplicationContext();
  const createSourcePosition = async (
    fields: Parameters<typeof parseNewPosition>[2],
  ) =>
    (
      await createLineupPosition(
        context,
        actor,
        parseNewPosition(EventContainerKind.Event, sourceEvent.id, fields),
      )
    ).position_id;

  const leadId = await createSourcePosition({
    name: "Lead",
    show_live_status: false,
  });
  await createSourcePosition({ name: "Pilot", parent_position_id: leadId });
  const escortId = await createSourcePosition({ name: "Escort" });

  // Paste into a different position, and duplicate
  await pasteLineupPosition(context, actor, {
    source_position_id: leadId,
    target_position_id: escortId,
    placement: PastePlacement.Inside,
  });
  await pasteLineupPosition(context, actor, {
    source_position_id: leadId,
    target_position_id: leadId,
    placement: PastePlacement.After,
  });

  expect(
    await findShowLiveStatus({ eventId: sourceEvent.id, templateId: null }),
  ).toEqual([
    { name: "Escort", showLiveStatus: true },
    { name: "Lead", showLiveStatus: false },
    { name: "Lead", showLiveStatus: false },
    { name: "Lead", showLiveStatus: false },
    { name: "Pilot", showLiveStatus: true },
    { name: "Pilot", showLiveStatus: true },
    { name: "Pilot", showLiveStatus: true },
  ]);

  // The clone of a lineup into a different event
  const copyEvent = await createAppEvent(actor.citizen!.id);
  await copyEventLineup(context, actor, {
    source_event_id: sourceEvent.id,
    target_event_id: copyEvent.id,
  });
  const expectedCopy = await findShowLiveStatus({
    eventId: sourceEvent.id,
    templateId: null,
  });
  expect(
    await findShowLiveStatus({ eventId: copyEvent.id, templateId: null }),
  ).toEqual(expectedCopy);

  // A template from the event, and an event from the template
  const template = await createEventTemplateFromEvent(context, actor, {
    source_event_id: copyEvent.id,
    name: "Vorlage",
  });
  expect(
    await findShowLiveStatus({ eventId: null, templateId: template.id }),
  ).toEqual(expectedCopy);

  const { event: eventFromTemplate } = await createEvent(
    context,
    actor,
    createEventInputSchema.parse({
      name: "Einsatz aus der Vorlage",
      start_time: new Date(
        TEST_NOW.getTime() + 2 * HOUR_IN_MILLISECONDS,
      ).toISOString(),
      end_time: new Date(
        TEST_NOW.getTime() + 3 * HOUR_IN_MILLISECONDS,
      ).toISOString(),
      visibility: EventVisibilityType.Public,
    }),
    { template: { templateId: template.id, copiesCover: false } },
  );
  expect(
    await findShowLiveStatus({
      eventId: eventFromTemplate.id,
      templateId: null,
    }),
  ).toEqual(expectedCopy);

  // The update of a template position
  const templateLead = await prisma.eventPosition.findFirstOrThrow({
    where: { templateId: template.id, name: "Lead", parentPositionId: null },
    select: { id: true },
  });
  await updateLineupPosition(
    context,
    actor,
    updateEventPositionInputSchema.parse({
      position_id: templateLead.id,
      show_live_status: true,
    }),
  );
  expect(
    auditEvents.find(
      ({ type }) => type === AuditEventType.EVENT_TEMPLATE_POSITION_UPDATED_V2,
    )?.data,
  ).toMatchObject({
    templateId: template.id,
    positionId: templateLead.id,
    previousShowLiveStatus: false,
    newShowLiveStatus: true,
  });
});
