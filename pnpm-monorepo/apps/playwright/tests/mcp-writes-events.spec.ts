import {
  AccessGrantGranteeKind,
  AccessGrantLevel,
  EventActivityType,
  EventSource,
  EventVisibility,
} from "@sam-monorepo/database/client";
import { expectAuditEvents } from "../fixtures/audit";
import {
  createAppEvent,
  createCitizen,
  createMcpCitizen,
  createRole,
  futureEvent,
} from "../fixtures/factories";
import {
  callForContent,
  callForError,
  CONFLICT_RESULT,
  FORBIDDEN_RESULT,
  NOT_FOUND_RESULT,
  VALIDATION_RESULT,
} from "../fixtures/mcp-client";
import { expect, test } from "../fixtures/test";

const START_TIME = "2099-07-15T20:00:00+02:00";
const END_TIME = "2099-07-15T22:00:00+02:00";

test.describe("the event write tools of the MCP server", () => {
  test("create_event creates a restricted event like the form, with its briefing, its activity entry and the audit event", async ({
    prisma,
    authorizeMcpClient,
    connectMcpClient,
  }) => {
    const escort = await createRole(prisma, { name: "Geleitschutz" });
    const hiddenRole = await createRole(prisma, { name: "Geheimdienst" });
    const organizer = await createMcpCitizen(prisma, {
      handle: "mcp-organisatorin",
      permissionStrings: [
        "event;read",
        "event;create",
        `otherRole;read;roleId=${escort.id}`,
      ],
    });
    const client = await connectMcpClient(
      (await authorizeMcpClient(organizer.user)).accessToken,
    );

    expect(
      await callForError(client, "create_event", {
        name: "Konvoi nach Pyro",
        start_time: END_TIME,
        end_time: START_TIME,
        visibility: "public",
      }),
    ).toMatch(VALIDATION_RESULT);
    expect(
      await callForError(client, "create_event", {
        name: "Konvoi nach Pyro",
        start_time: START_TIME,
        end_time: END_TIME,
        visibility: "restricted",
      }),
    ).toMatch(VALIDATION_RESULT);
    expect(
      await callForError(client, "create_event", {
        name: "Konvoi nach Pyro",
        start_time: START_TIME,
        end_time: END_TIME,
        visibility: "restricted",
        visibility_role_ids: [hiddenRole.id],
      }),
    ).toMatch(VALIDATION_RESULT);
    /**
     * The description and the sign-up note of the Discord event must fit
     * into 1000 characters
     */
    expect(
      await callForError(client, "create_event", {
        name: "Konvoi nach Pyro",
        description: "a".repeat(1000),
        start_time: START_TIME,
        end_time: END_TIME,
        visibility: "public",
      }),
    ).toMatch(VALIDATION_RESULT);
    expect(await prisma.event.count()).toBe(0);

    const result = await callForContent(client, "create_event", {
      name: "Konvoi nach Pyro",
      description: "Treffpunkt ist Port Tressler.",
      start_time: START_TIME,
      end_time: END_TIME,
      visibility: "restricted",
      visibility_role_ids: [escort.id],
    });
    expect(result).toMatchObject({
      event: {
        name: "Konvoi nach Pyro",
        description: "Treffpunkt ist Port Tressler.",
        start_time: "2099-07-15T18:00:00.000Z",
        end_time: "2099-07-15T20:00:00.000Z",
        visibility: "restricted",
        visibility_role_ids: [escort.id],
        source: "app",
        lineup_enabled: false,
        created_by: { id: organizer.entity.id, handle: "mcp-organisatorin" },
        owner: { id: organizer.entity.id, handle: "mcp-organisatorin" },
        managers: [],
        manager_role_ids: [],
        participants: [],
        can_manage: true,
        is_updatable: true,
        is_participating: false,
      },
    });

    const event = await prisma.event.findFirstOrThrow({
      include: { wikiPages: true, activities: true, accessGrants: true },
    });
    expect(event).toMatchObject({
      source: EventSource.APP,
      createdById: organizer.entity.id,
    });
    /** Restricted: no "everyone" grant */
    expect(
      event.accessGrants.some(
        ({ granteeKind }) => granteeKind === AccessGrantGranteeKind.everyone,
      ),
    ).toBe(false);
    expect(event.wikiPages).toHaveLength(1);
    expect(event.activities.map((activity) => activity.type)).toEqual([
      EventActivityType.CREATED,
    ]);

    await expectAuditEvents(prisma, ["EVENT_CREATED_IN_APP"]);
    expect(
      await prisma.auditEvent.findFirstOrThrow({
        where: { type: "EVENT_CREATED_IN_APP" },
        select: { createdById: true, data: true },
      }),
    ).toEqual({
      createdById: organizer.user.id,
      data: { eventId: event.id, name: "Konvoi nach Pyro" },
    });
  });

  test("update_event changes only the given fields, writes nothing for the same values, enables the lineup and turns the participation off", async ({
    prisma,
    authorizeMcpClient,
    connectMcpClient,
  }) => {
    const organizer = await createMcpCitizen(prisma, {
      handle: "mcp-eventleiter",
      permissionStrings: ["event;read"],
    });
    const event = await createAppEvent(prisma, {
      name: "Bergbau-Abend",
      description: "Quantanium im Aaron Halo.",
      createdById: organizer.entity.id,
      ...futureEvent(),
    });
    const client = await connectMcpClient(
      (await authorizeMcpClient(organizer.user)).accessToken,
    );

    expect(
      await callForContent(client, "update_event", {
        event_id: event.id,
        name: "Bergbau-Nacht",
        start_time: START_TIME,
        // A time without an offset is a wall time in Europe/Berlin
        end_time: "2099-07-16T01:00",
      }),
    ).toMatchObject({
      event: {
        name: "Bergbau-Nacht",
        description: "Quantanium im Aaron Halo.",
        start_time: "2099-07-15T18:00:00.000Z",
        end_time: "2099-07-15T23:00:00.000Z",
      },
      changes: ["name", "schedule"],
    });

    expect(
      await callForContent(client, "update_event", {
        event_id: event.id,
        name: "Bergbau-Nacht",
      }),
    ).toMatchObject({ changes: [] });

    expect(
      await callForContent(client, "update_event", {
        event_id: event.id,
        lineup_enabled: true,
      }),
    ).toMatchObject({
      event: { lineup_enabled: true },
      changes: ["lineup_enabled"],
    });

    expect(
      await callForContent(client, "update_event", {
        event_id: event.id,
        participation_enabled: false,
      }),
    ).toMatchObject({
      event: { participation_enabled: false, participants: [] },
      changes: ["participation_enabled"],
    });

    // The entries of one transaction have the same time, thus sorted by type
    expect(
      (await prisma.eventActivity.findMany({ where: { eventId: event.id } }))
        .map((activity) => activity.type)
        .toSorted(),
    ).toEqual(
      [
        EventActivityType.TITLE_UPDATED,
        EventActivityType.SCHEDULE_UPDATED,
        EventActivityType.LINEUP_TOGGLED,
        EventActivityType.PARTICIPATION_TOGGLED,
      ].toSorted(),
    );

    await expectAuditEvents(prisma, [
      "EVENT_UPDATED_IN_APP",
      "EVENT_LINEUP_STATUS_CHANGED",
      "EVENT_PARTICIPATION_STATUS_CHANGED",
    ]);
    expect(
      await prisma.auditEvent.findMany({
        where: { type: "EVENT_UPDATED_IN_APP" },
        select: { createdById: true, data: true },
      }),
    ).toEqual([
      {
        createdById: organizer.user.id,
        data: { eventId: event.id, changedFields: ["name", "schedule"] },
      },
    ]);
  });

  test("update_my_event_participation signs up and cancels the sign-up, and a repeated sign-up writes no second audit event", async ({
    prisma,
    authorizeMcpClient,
    connectMcpClient,
  }) => {
    const organizer = await createCitizen(prisma, { handle: "mcp-gastgeber" });
    const pilot = await createMcpCitizen(prisma, {
      handle: "mcp-pilot",
      permissionStrings: ["event;read"],
    });
    const event = await createAppEvent(prisma, {
      name: "Rennen auf Daymar",
      createdById: organizer.entity.id,
      ...futureEvent(),
    });
    const client = await connectMcpClient(
      (await authorizeMcpClient(pilot.user)).accessToken,
    );
    const pilotReference = { id: pilot.entity.id, handle: "mcp-pilot" };

    const signUp = {
      event_id: event.id,
      action: "sign_up",
      comment: "Mit meiner Mustang Alpha.",
    };
    expect(
      await callForContent(client, "update_my_event_participation", signUp),
    ).toMatchObject({
      is_participating: true,
      participants: [
        { citizen: pilotReference, comment: "Mit meiner Mustang Alpha." },
      ],
    });
    await callForContent(client, "update_my_event_participation", signUp);

    expect(
      await callForContent(client, "update_my_event_participation", {
        event_id: event.id,
        action: "cancel",
      }),
    ).toMatchObject({ is_participating: false, participants: [] });
    expect(
      await callForError(client, "update_my_event_participation", {
        event_id: event.id,
        action: "cancel",
      }),
    ).toMatch(CONFLICT_RESULT);

    await expectAuditEvents(prisma, [
      "EVENT_PARTICIPATION_SIGNED_UP",
      "EVENT_PARTICIPATION_CANCELLED",
    ]);
    expect(
      await prisma.auditEvent.count({
        where: {
          type: {
            in: [
              "EVENT_PARTICIPATION_SIGNED_UP",
              "EVENT_PARTICIPATION_COMMENT_UPDATED",
            ],
          },
          createdById: pilot.user.id,
        },
      }),
    ).toBe(1);
  });

  test("a manager invites over MCP, and the citizen declines, then accepts a new invitation", async ({
    prisma,
    authorizeMcpClient,
    connectMcpClient,
  }) => {
    const organizer = await createMcpCitizen(prisma, {
      handle: "mcp-einladerin",
      permissionStrings: ["event;read"],
    });
    const guest = await createMcpCitizen(prisma, {
      handle: "mcp-gast",
      permissionStrings: ["event;read"],
    });
    const event = await createAppEvent(prisma, {
      name: "Konvoi mit Einladung",
      createdById: organizer.entity.id,
      ...futureEvent(),
    });
    const organizerClient = await connectMcpClient(
      (await authorizeMcpClient(organizer.user)).accessToken,
    );
    const guestClient = await connectMcpClient(
      (await authorizeMcpClient(guest.user)).accessToken,
    );
    const guestReference = { id: guest.entity.id, handle: "mcp-gast" };
    const invite = {
      event_id: event.id,
      action: "invite",
      citizen_ids: [guest.entity.id],
      message: "Bist du dabei?",
    };

    expect(
      await callForContent(
        organizerClient,
        "update_event_participants",
        invite,
      ),
    ).toMatchObject({
      event: {
        participants: [],
        invitations: [
          {
            citizen: guestReference,
            status: "open",
            message: "Bist du dabei?",
            invited_by: { id: organizer.entity.id, handle: "mcp-einladerin" },
          },
        ],
      },
      changed_citizen_ids: [guest.entity.id],
    });
    expect(
      await callForContent(
        organizerClient,
        "update_event_participants",
        invite,
      ),
    ).toMatchObject({ changed_citizen_ids: [] });

    expect(
      await callForContent(guestClient, "update_my_event_participation", {
        event_id: event.id,
        action: "decline_invitation",
        comment: "Keine Zeit.",
      }),
    ).toMatchObject({
      is_participating: false,
      invitations: [
        {
          citizen: guestReference,
          status: "declined",
          decline_comment: "Keine Zeit.",
        },
      ],
    });
    expect(
      await callForError(guestClient, "update_my_event_participation", {
        event_id: event.id,
        action: "accept_invitation",
      }),
    ).toMatch(CONFLICT_RESULT);

    await callForContent(organizerClient, "update_event_participants", invite);
    expect(
      await callForContent(organizerClient, "update_event_participants", {
        event_id: event.id,
        action: "withdraw_invitation",
        citizen_ids: [guest.entity.id],
      }),
    ).toMatchObject({
      // The latest invitation of the citizen counts, thus the decline is gone
      event: { invitations: [] },
      changed_citizen_ids: [guest.entity.id],
    });

    await callForContent(organizerClient, "update_event_participants", invite);
    expect(
      await callForContent(guestClient, "update_my_event_participation", {
        event_id: event.id,
        action: "accept_invitation",
        comment: "Doch Zeit.",
      }),
    ).toMatchObject({
      is_participating: true,
      participants: [{ citizen: guestReference, comment: "Doch Zeit." }],
      invitations: [],
    });

    await expectAuditEvents(prisma, [
      "EVENT_PARTICIPANT_INVITED",
      "EVENT_INVITATION_DECLINED",
      "EVENT_INVITATION_WITHDRAWN",
      "EVENT_INVITATION_ACCEPTED",
      "EVENT_PARTICIPATION_SIGNED_UP",
    ]);
    expect(
      await prisma.eventActivity.count({
        where: {
          eventId: event.id,
          type: {
            in: [
              EventActivityType.INVITATION_CREATED,
              EventActivityType.INVITATION_DECLINED,
              EventActivityType.INVITATION_WITHDRAWN,
              EventActivityType.INVITATION_ACCEPTED,
            ],
          },
        },
      }),
    ).toBe(6);
  });

  test("update_event requires applications, a citizen withdraws an application and applies again, and a manager declines one application and approves another", async ({
    prisma,
    authorizeMcpClient,
    connectMcpClient,
  }) => {
    const organizer = await createMcpCitizen(prisma, {
      handle: "mcp-tuersteherin",
      permissionStrings: ["event;read"],
    });
    const welcomeGuest = await createMcpCitizen(prisma, {
      handle: "mcp-willkommen",
      permissionStrings: ["event;read"],
    });
    const declinedGuest = await createMcpCitizen(prisma, {
      handle: "mcp-abgewiesen",
      permissionStrings: ["event;read"],
    });
    const event = await createAppEvent(prisma, {
      name: "Konvoi auf Anfrage",
      createdById: organizer.entity.id,
      ...futureEvent(),
    });
    // One after the other: the authorization of each client uses the same page
    const organizerClient = await connectMcpClient(
      (await authorizeMcpClient(organizer.user)).accessToken,
    );
    const welcomeClient = await connectMcpClient(
      (await authorizeMcpClient(welcomeGuest.user)).accessToken,
    );
    const declinedClient = await connectMcpClient(
      (await authorizeMcpClient(declinedGuest.user)).accessToken,
    );

    expect(
      await callForContent(organizerClient, "update_event", {
        event_id: event.id,
        application_required: true,
      }),
    ).toMatchObject({
      event: { application_required: true },
      changes: ["application_required"],
    });

    await callForContent(welcomeClient, "update_my_event_participation", {
      event_id: event.id,
      action: "apply",
    });
    expect(
      await callForContent(welcomeClient, "update_my_event_participation", {
        event_id: event.id,
        action: "withdraw_application",
      }),
    ).toMatchObject({ applications: [] });
    await callForContent(welcomeClient, "update_my_event_participation", {
      event_id: event.id,
      action: "apply",
      comment: "Mit der Hornet.",
    });
    expect(
      await callForContent(declinedClient, "update_my_event_participation", {
        event_id: event.id,
        action: "apply",
      }),
    ).toMatchObject({
      is_participating: false,
      applications: [
        {
          citizen: { id: declinedGuest.entity.id, handle: "mcp-abgewiesen" },
          status: "open",
        },
        {
          citizen: { id: welcomeGuest.entity.id, handle: "mcp-willkommen" },
          status: "open",
          comment: "Mit der Hornet.",
        },
      ],
    });

    expect(
      await callForContent(organizerClient, "update_event_participants", {
        event_id: event.id,
        action: "decline_application",
        citizen_ids: [declinedGuest.entity.id],
        reason: "Kein Platz mehr.",
      }),
    ).toMatchObject({
      event: {
        participants: [],
        applications: [
          {
            citizen: { id: declinedGuest.entity.id },
            status: "declined",
            decline_reason: "Kein Platz mehr.",
            declined_by: { id: organizer.entity.id },
          },
          { citizen: { id: welcomeGuest.entity.id }, status: "open" },
        ],
      },
      changed_citizen_ids: [declinedGuest.entity.id],
    });

    expect(
      await callForContent(organizerClient, "update_event_participants", {
        event_id: event.id,
        action: "approve_application",
        citizen_ids: [welcomeGuest.entity.id],
      }),
    ).toMatchObject({
      event: {
        participants: [
          {
            citizen: { id: welcomeGuest.entity.id },
            comment: "Mit der Hornet.",
          },
        ],
        applications: [{ citizen: { id: declinedGuest.entity.id } }],
      },
      changed_citizen_ids: [welcomeGuest.entity.id],
    });

    await expectAuditEvents(prisma, [
      "EVENT_APPLICATION_REQUIREMENT_CHANGED",
      "EVENT_APPLICATION_CREATED",
      "EVENT_APPLICATION_WITHDRAWN",
      "EVENT_APPLICATION_DECLINED",
      "EVENT_APPLICATION_APPROVED",
    ]);
  });

  test("a manager adds and removes participants and managers, but cannot add a citizen who cannot see the event", async ({
    prisma,
    authorizeMcpClient,
    connectMcpClient,
  }) => {
    const wingRole = await createRole(prisma, { name: "Staffelführung" });
    const organizer = await createMcpCitizen(prisma, {
      handle: "mcp-flottenchef",
      permissionStrings: ["event;read", `otherRole;read;roleId=${wingRole.id}`],
    });
    const wingman = await createCitizen(prisma, {
      handle: "mcp-fluegelmann",
      permissionStrings: ["event;read"],
    });
    const outsider = await createCitizen(prisma, { handle: "mcp-aussen" });
    const deputy = await createCitizen(prisma, {
      handle: "mcp-stellvertreterin",
    });
    const event = await createAppEvent(prisma, {
      name: "Patrouille im Stanton-System",
      createdById: organizer.entity.id,
      ...futureEvent(),
    });
    const client = await connectMcpClient(
      (await authorizeMcpClient(organizer.user)).accessToken,
    );

    expect(
      await callForError(client, "update_event_participants", {
        event_id: event.id,
        action: "add",
        citizen_ids: [wingman.entity.id, outsider.entity.id],
      }),
    ).toMatch(VALIDATION_RESULT);

    expect(
      await callForContent(client, "update_event_participants", {
        event_id: event.id,
        action: "add",
        citizen_ids: [wingman.entity.id],
        comment: "Als Geleitschutz.",
      }),
    ).toMatchObject({
      event: {
        participants: [
          {
            citizen: { id: wingman.entity.id, handle: "mcp-fluegelmann" },
            comment: "Als Geleitschutz.",
          },
        ],
      },
      changed_citizen_ids: [wingman.entity.id],
    });

    expect(
      await callForContent(client, "update_event_participants", {
        event_id: event.id,
        action: "remove",
        citizen_ids: [wingman.entity.id],
        reason: "Doppelt eingeplant.",
      }),
    ).toMatchObject({
      event: { participants: [] },
      changed_citizen_ids: [wingman.entity.id],
    });
    expect(
      await callForError(client, "update_event_participants", {
        event_id: event.id,
        action: "remove",
        citizen_ids: [wingman.entity.id],
      }),
    ).toMatch(CONFLICT_RESULT);

    // The owner manages the event already
    expect(
      await callForContent(client, "update_event_managers", {
        event_id: event.id,
        action: "add",
        citizen_ids: [deputy.entity.id, organizer.entity.id],
        role_ids: [wingRole.id],
      }),
    ).toMatchObject({
      owner: { id: organizer.entity.id, handle: "mcp-flottenchef" },
      managers: [{ id: deputy.entity.id, handle: "mcp-stellvertreterin" }],
      manager_role_ids: [wingRole.id],
    });
    expect(
      await callForError(client, "update_event_managers", {
        event_id: event.id,
        action: "remove",
        citizen_ids: [organizer.entity.id],
      }),
    ).toMatch(CONFLICT_RESULT);
    expect(
      await callForContent(client, "update_event_managers", {
        event_id: event.id,
        action: "remove",
        citizen_ids: [deputy.entity.id],
        role_ids: [wingRole.id],
      }),
    ).toMatchObject({
      owner: { id: organizer.entity.id, handle: "mcp-flottenchef" },
      managers: [],
      manager_role_ids: [],
    });
    // A repeated removal changes nothing
    expect(
      await callForError(client, "update_event_managers", {
        event_id: event.id,
        action: "remove",
        role_ids: [wingRole.id],
      }),
    ).toMatch(CONFLICT_RESULT);

    expect(
      (
        await prisma.eventActivity.findMany({
          where: {
            eventId: event.id,
            type: {
              in: [
                EventActivityType.MANAGER_ADDED,
                EventActivityType.MANAGER_REMOVED,
              ],
            },
          },
          select: { type: true, payload: true },
        })
      ).map(({ type, payload }) => ({ type, payload })),
    ).toEqual(
      expect.arrayContaining([
        {
          type: EventActivityType.MANAGER_ADDED,
          payload: { citizenId: deputy.entity.id },
        },
        {
          type: EventActivityType.MANAGER_ADDED,
          payload: { roleId: wingRole.id },
        },
        {
          type: EventActivityType.MANAGER_REMOVED,
          payload: { citizenId: deputy.entity.id },
        },
        {
          type: EventActivityType.MANAGER_REMOVED,
          payload: { roleId: wingRole.id },
        },
      ]),
    );

    await expectAuditEvents(prisma, [
      "EVENT_PARTICIPANT_ADDED_BY_MANAGER",
      "EVENT_PARTICIPANT_REMOVED_BY_MANAGER",
      "ACCESS_GRANTS_REPLACED",
    ]);
  });

  test("delete_event deletes the event, but not an event that is published on Discord", async ({
    prisma,
    authorizeMcpClient,
    connectMcpClient,
  }) => {
    const pilots = await createRole(prisma, { name: "Piloten" });
    const organizer = await createMcpCitizen(prisma, {
      handle: "mcp-planerin",
      permissionStrings: ["event;read", `otherRole;read;roleId=${pilots.id}`],
    });
    const event = await createAppEvent(prisma, {
      name: "Abgesagte Übung",
      createdById: organizer.entity.id,
      ...futureEvent(),
    });
    const publishedEvent = await createAppEvent(prisma, {
      name: "Öffentliche Übung",
      createdById: organizer.entity.id,
      ...futureEvent(),
    });
    await prisma.event.update({
      where: { id: publishedEvent.id },
      data: {
        discordPublishedId: "1300000000000000001",
        discordPublishedAt: new Date(),
        discordPublishedById: organizer.entity.id,
        discordPublishedLocation: "Port Olisar",
      },
    });
    const client = await connectMcpClient(
      (await authorizeMcpClient(organizer.user)).accessToken,
    );

    // Only the web app syncs an event with Discord, thus the Discord event
    // would keep the old data
    expect(
      await callForError(client, "delete_event", {
        event_id: publishedEvent.id,
      }),
    ).toMatch(CONFLICT_RESULT);
    expect(
      await callForError(client, "update_event", {
        event_id: publishedEvent.id,
        name: "Verschobene Übung",
      }),
    ).toMatch(CONFLICT_RESULT);
    // The guild keeps seeing the Discord event of a restricted event
    expect(
      await callForError(client, "update_event", {
        event_id: publishedEvent.id,
        visibility: "restricted",
        visibility_role_ids: [pilots.id],
      }),
    ).toMatch(CONFLICT_RESULT);
    expect(
      await prisma.event.findUniqueOrThrow({
        where: { id: publishedEvent.id },
        include: {
          accessGrants: {
            where: { level: { not: AccessGrantLevel.owner } },
            select: { granteeKind: true },
          },
        },
      }),
    ).toMatchObject({
      name: "Öffentliche Übung",
      accessGrants: [{ granteeKind: AccessGrantGranteeKind.everyone }],
      deletedAt: null,
    });

    expect(
      await callForContent(client, "delete_event", { event_id: event.id }),
    ).toEqual({ event_id: event.id });
    expect(
      await prisma.event.findUniqueOrThrow({ where: { id: event.id } }),
    ).toMatchObject({
      deletedAt: expect.any(Date),
      deletedById: organizer.entity.id,
    });
    expect(
      await callForError(client, "get_event", { event_id: event.id }),
    ).toMatch(NOT_FOUND_RESULT);

    await expectAuditEvents(prisma, ["EVENT_DELETED_IN_APP"]);
  });

  test("a user who cannot manage the event cannot change it, and create_event needs event;create", async ({
    prisma,
    authorizeMcpClient,
    connectMcpClient,
  }) => {
    const organizer = await createCitizen(prisma, { handle: "mcp-chefin" });
    const bystander = await createMcpCitizen(prisma, {
      handle: "mcp-zuschauer",
      permissionStrings: ["event;read"],
    });
    const event = await createAppEvent(prisma, {
      name: "Geschlossene Runde",
      createdById: organizer.entity.id,
      ...futureEvent(),
    });
    const client = await connectMcpClient(
      (await authorizeMcpClient(bystander.user)).accessToken,
    );

    const toolNames = await client.listToolNames();
    expect(toolNames).toEqual(
      expect.arrayContaining(["update_event", "update_my_event_participation"]),
    );
    expect(toolNames).not.toContain("create_event");

    expect(
      await callForError(client, "update_event", {
        event_id: event.id,
        name: "Übernommene Runde",
      }),
    ).toMatch(FORBIDDEN_RESULT);
    expect(
      await callForError(client, "delete_event", { event_id: event.id }),
    ).toMatch(FORBIDDEN_RESULT);
    expect(
      await callForError(client, "update_event_managers", {
        event_id: event.id,
        action: "add",
        citizen_ids: [bystander.entity.id],
      }),
    ).toMatch(FORBIDDEN_RESULT);

    expect(
      await prisma.event.findUniqueOrThrow({
        where: { id: event.id },
        include: {
          accessGrants: { where: { level: { not: AccessGrantLevel.owner } } },
        },
      }),
    ).toMatchObject({
      name: "Geschlossene Runde",
      deletedAt: null,
      accessGrants: [expect.objectContaining({ granteeKind: "everyone" })],
    });
    expect(
      await prisma.auditEvent.count({
        where: {
          OR: [
            { type: { startsWith: "EVENT_" } },
            { type: { startsWith: "ACCESS_" } },
          ],
        },
      }),
    ).toBe(0);
  });

  test("a citizen who cannot see a restricted event can neither sign up for it nor apply to it", async ({
    prisma,
    authorizeMcpClient,
    connectMcpClient,
  }) => {
    const organizer = await createCitizen(prisma, { handle: "mcp-geheimrat" });
    const officers = await createRole(prisma, { name: "Offiziere" });
    const outsider = await createMcpCitizen(prisma, {
      handle: "mcp-aussenstehend",
      permissionStrings: ["event;read"],
    });
    const secretEvent = await createAppEvent(prisma, {
      name: "Geheime Besprechung",
      createdById: organizer.entity.id,
      ...futureEvent(),
      visibility: EventVisibility.RESTRICTED,
      visibilityRoleIds: [officers.id],
    });
    const secretApplicationEvent = await createAppEvent(prisma, {
      name: "Geheimer Einsatz auf Anfrage",
      createdById: organizer.entity.id,
      ...futureEvent(),
      visibility: EventVisibility.RESTRICTED,
      visibilityRoleIds: [officers.id],
    });
    await prisma.event.update({
      where: { id: secretApplicationEvent.id },
      data: { applicationRequired: true },
    });
    const client = await connectMcpClient(
      (await authorizeMcpClient(outsider.user)).accessToken,
    );

    expect(
      await callForError(client, "update_my_event_participation", {
        event_id: secretEvent.id,
        action: "sign_up",
      }),
    ).toMatch(NOT_FOUND_RESULT);
    expect(
      await callForError(client, "update_my_event_participation", {
        event_id: secretApplicationEvent.id,
        action: "apply",
      }),
    ).toMatch(NOT_FOUND_RESULT);

    expect(await prisma.eventParticipant.count()).toBe(0);
    expect(await prisma.eventApplication.count()).toBe(0);
  });
});
