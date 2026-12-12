import { prisma } from "@sam-monorepo/database";
import { EventSource, EventVisibility } from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  AccessItemKind,
  AccessLevel,
  type AccessGrant,
  type AccessGrantee,
} from "@sam-monorepo/domain";
import { beforeEach, describe, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { toAccessGrantCreateData } from "../access/accessGrantRows.js";
import type { Actor } from "../actor.js";
import { createEventTemplateFromEvent } from "./createEventTemplateFromEvent.js";
import {
  buildVisibleEventTemplatesWhere,
  EVENT_TEMPLATE_ACCESS_SELECT,
  resolveEventTemplateAccess,
  toEventTemplateViewer,
} from "./eventTemplateAccess.js";

beforeEach(async () => {
  await truncateAllTables();
});

const LEVELS = [AccessLevel.View, AccessLevel.Edit, AccessLevel.Manage];

const createGrants = (
  item: { readonly kind: AccessItemKind; readonly id: string },
  grants: readonly AccessGrant[],
) =>
  prisma.accessGrant.createMany({
    data: grants.map((grant) => toAccessGrantCreateData(item, grant, null)),
  });

const createTemplate = async (
  name: string,
  ownerId: string | null,
  grants: readonly AccessGrant[],
  deletedAt: Date | null = null,
) => {
  const template = await prisma.eventTemplate.create({
    data: { name, ownerId, deletedAt },
    select: { id: true },
  });
  await createGrants(
    { kind: AccessItemKind.EventTemplate, id: template.id },
    grants,
  );

  return template.id;
};

/** Each template exists one time active and one time deleted */
const createTemplatePair = async (
  name: string,
  ownerId: string | null,
  grants: readonly AccessGrant[],
) => {
  await createTemplate(name, ownerId, grants);
  await createTemplate(`${name} (gelöscht)`, ownerId, grants, new Date());
};

const toGrantsOfEachLevel = (grantee: AccessGrantee) =>
  LEVELS.map((level) => [{ grantee, level }]);

describe("buildVisibleEventTemplatesWhere", () => {
  test("finds exactly the templates where resolveAccess() gives View", async () => {
    const owner = await prisma.citizen.create({ data: { handle: "owner" } });
    const sharedCitizen = await prisma.citizen.create({
      data: { handle: "shared" },
    });
    const otherCitizen = await prisma.citizen.create({
      data: { handle: "other" },
    });
    const pilotRole = await prisma.role.create({ data: { name: "Pilot" } });
    const otherRole = await prisma.role.create({ data: { name: "Andere" } });

    const grantSets: AccessGrant[][] = [
      [],
      ...toGrantsOfEachLevel({
        kind: AccessGranteeKind.Citizen,
        citizenId: sharedCitizen.id,
      }),
      ...toGrantsOfEachLevel({
        kind: AccessGranteeKind.Role,
        roleId: pilotRole.id,
      }),
      ...toGrantsOfEachLevel({ kind: AccessGranteeKind.Everyone }),
      [
        {
          grantee: { kind: AccessGranteeKind.Role, roleId: otherRole.id },
          level: AccessLevel.Edit,
        },
      ],
    ];
    for (const [index, grants] of grantSets.entries()) {
      await createTemplatePair(`Vorlage ${index}`, owner.id, grants);
      await createTemplatePair(`Fremde Vorlage ${index}`, otherCitizen.id, []);
    }
    /** NULL after the hard delete of the owner */
    await createTemplatePair("Vorlage ohne Besitzer", null, []);

    const viewers: Record<string, Actor> = {
      owner: createTestActor({
        userId: "owner",
        citizen: { id: owner.id, handle: "owner" },
      }),
      sharedCitizen: createTestActor({
        userId: "shared",
        citizen: { id: sharedCitizen.id, handle: "shared" },
      }),
      pilot: createTestActor({
        userId: "pilot",
        citizen: { id: otherCitizen.id, handle: "other" },
        roleIds: [pilotRole.id],
      }),
      pilotWithoutCitizen: createTestActor({
        userId: "pilot-without-citizen",
        roleIds: [pilotRole.id],
      }),
      eventManager: createTestActor({
        userId: "event-manager",
        permissionStrings: ["event;manage"],
      }),
      shareManager: createTestActor({
        userId: "share-manager",
        citizen: { id: sharedCitizen.id, handle: "shared" },
        permissionStrings: ["eventTemplateShare;manage"],
      }),
      nobody: createTestActor({ userId: "nobody" }),
    };

    const allTemplates = await prisma.eventTemplate.findMany({
      select: EVENT_TEMPLATE_ACCESS_SELECT,
    });
    const visibleCounts: Record<string, number> = {};

    for (const [name, actor] of Object.entries(viewers)) {
      const viewer = toEventTemplateViewer(actor);
      const foundIds = await prisma.eventTemplate.findMany({
        where: buildVisibleEventTemplatesWhere(viewer),
        select: { id: true },
      });
      const expectedIds = allTemplates
        .filter(
          (template) => resolveEventTemplateAccess(template, viewer).canView,
        )
        .map(({ id }) => id);

      expect(
        foundIds.map(({ id }) => id).toSorted(),
        `the templates of the viewer ${name}`,
      ).toEqual(expectedIds.toSorted());
      visibleCounts[name] = expectedIds.length;
    }

    /** The comparison above is only meaningful with different results */
    expect(visibleCounts).toEqual({
      /** The own templates, also the deleted ones */
      owner: 22,
      /** The everyone and the citizen grants, not the deleted templates */
      sharedCitizen: 6,
      /** The own templates of the citizen, also the deleted ones */
      pilot: 28,
      pilotWithoutCitizen: 6,
      eventManager: allTemplates.length,
      shareManager: 6,
      nobody: 3,
    });
  });
});

describe("createEventTemplateFromEvent", () => {
  test("a manager of the event gets a template with the visibility of the event grants", async () => {
    const owner = await prisma.citizen.create({ data: { handle: "owner" } });
    const manager = await prisma.citizen.create({
      data: { handle: "manager" },
    });
    const pilotRole = await prisma.role.create({ data: { name: "Pilot" } });
    const event = await prisma.event.create({
      data: {
        source: EventSource.APP,
        name: "Einsatz",
        startTime: new Date(TEST_NOW.getTime() - 60 * 60 * 1000),
        ownerId: owner.id,
      },
      select: { id: true },
    });
    await createGrants({ kind: AccessItemKind.Event, id: event.id }, [
      {
        grantee: { kind: AccessGranteeKind.Everyone },
        level: AccessLevel.View,
      },
      {
        grantee: { kind: AccessGranteeKind.Role, roleId: pilotRole.id },
        level: AccessLevel.View,
      },
      {
        grantee: { kind: AccessGranteeKind.Citizen, citizenId: manager.id },
        level: AccessLevel.Manage,
      },
    ]);
    const actor = createTestActor({
      userId: "manager",
      citizen: { id: manager.id, handle: "manager" },
      permissionStrings: ["event;read", "event;create"],
    });
    const { context } = createTestApplicationContext();

    const { id } = await createEventTemplateFromEvent(context, actor, {
      source_event_id: event.id,
      name: "Vorlage",
    });

    /** The visibility is only the prefill of the events from the template */
    expect(
      await prisma.eventTemplate.findUniqueOrThrow({
        where: { id },
        select: {
          ownerId: true,
          ownedById: true,
          visibility: true,
          visibilityRoles: { select: { roleId: true } },
          accessGrants: { select: { id: true } },
        },
      }),
    ).toEqual({
      ownerId: manager.id,
      ownedById: manager.id,
      visibility: EventVisibility.PUBLIC,
      visibilityRoles: [{ roleId: pilotRole.id }],
      accessGrants: [],
    });
  });
});
