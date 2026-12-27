import {
  ConfirmationStatus,
  EventVisibility,
  OrganizationMembershipType,
  OrganizationMembershipVisibility,
  TaskRewardType,
  TaskVisibility,
} from "@sam-monorepo/database/client";
import { WikiPageVisibilityChoice } from "@sam-monorepo/domain";
import {
  AccessLevel,
  addCitizenToOrganization,
  createAppEvent,
  createCitizen,
  createMcpCitizen,
  createRole,
  createVariant,
  createWikiPage,
  futureEvent,
  LINEUP_PERMISSIONS,
  ownerGrantRows,
  redactedEmailOf,
  roleGrant,
  wikiDocument,
  wikiHeading,
  wikiParagraph,
} from "../fixtures/factories";
import {
  callForContent,
  callForError,
  FORBIDDEN_RESULT,
  NOT_FOUND_RESULT,
  UNKNOWN_TOOL_ERROR_CODE,
} from "../fixtures/mcp-client";
import { expect, test } from "../fixtures/test";

/**
 * These tools need no permission, or they check each item (the wiki pages, the
 * own citizen). In the order of `tools/list`: by group, then by name.
 */
const TOOLS_WITHOUT_PERMISSION = [
  "get_user",
  "list_my_notifications",
  "update_notification",
  "search",
  "get_citizen",
  "get_permission_catalog",
  "get_wiki_page",
  "list_wiki_pages",
  "search_wiki",
  "list_changelog_entries",
  "list_game_patches",
  "list_external_apps",
];

test.describe("the read tools of the MCP server", () => {
  test("a user without permissions sees only the tools that need none, and reads only the own user and the own citizen", async ({
    prisma,
    authorizeMcpClient,
    connectMcpClient,
  }) => {
    const outsider = await createMcpCitizen(prisma, {
      handle: "mcp-ohne-rechte",
    });
    const stranger = await createCitizen(prisma, { handle: "mcp-fremder" });
    const client = await connectMcpClient(
      (await authorizeMcpClient(outsider.user)).accessToken,
    );

    expect(await client.listToolNames()).toEqual(TOOLS_WITHOUT_PERMISSION);
    await expect(client.callTool("list_citizens")).rejects.toMatchObject({
      code: UNKNOWN_TOOL_ERROR_CODE,
    });

    expect(
      await callForContent(client, "get_citizen", {
        citizen_id: outsider.entity.id,
      }),
    ).toMatchObject({ id: outsider.entity.id, handle: "mcp-ohne-rechte" });
    expect(
      await callForError(client, "get_citizen", {
        citizen_id: stranger.entity.id,
      }),
    ).toMatch(FORBIDDEN_RESULT);

    const ownUser = {
      id: outsider.user.id,
      email: redactedEmailOf(outsider.user),
      citizen: { id: outsider.entity.id, handle: "mcp-ohne-rechte" },
      ban: null,
      client: {
        admin_mode: false,
        permission_count: 2,
        tool_groups: expect.arrayContaining(["users"]),
        settings_page_url: expect.stringMatching(/\/app\/ai-agents\/clients$/),
      },
    };
    expect(await callForContent(client, "get_user")).toMatchObject(ownUser);
    expect(
      await callForContent(client, "get_user", { user_id: outsider.user.id }),
    ).toMatchObject(ownUser);
    expect(
      await callForError(client, "get_user", { user_id: stranger.user.id }),
    ).toMatch(FORBIDDEN_RESULT);
  });

  test("a spynet reader finds citizens and organizations and reads only the notes of the permitted note types", async ({
    prisma,
    authorizeMcpClient,
    connectMcpClient,
    synchronizeSearchIndex,
  }) => {
    const observation = await prisma.noteType.create({
      data: { name: "Beobachtung" },
    });
    const rumour = await prisma.noteType.create({ data: { name: "Gerücht" } });
    const secret = await prisma.classificationLevel.create({
      data: { name: "Geheim" },
    });
    const analyst = await createMcpCitizen(prisma, {
      handle: "mcp-analyst",
      permissionStrings: [
        "citizen;read",
        "spynetCitizen;read",
        "organization;read",
        "organizationMembership;read",
        `note;read;noteTypeId=${observation.id};classificationLevelId=*`,
      ],
    });
    const target = await createCitizen(prisma, { handle: "komet-pilot" });
    const organization = await prisma.organization.create({
      data: { name: "Roter Komet", spectrumId: "ROTKOMET" },
    });
    await prisma.activeOrganizationMembership.create({
      data: {
        organizationId: organization.id,
        citizenId: target.entity.id,
        type: OrganizationMembershipType.MAIN,
        visibility: OrganizationMembershipVisibility.PUBLIC,
      },
    });
    const confirmation = {
      confirmed: ConfirmationStatus.CONFIRMED,
      confirmedAt: new Date(),
    };
    await prisma.citizenLog.createMany({
      data: [
        {
          citizenId: target.entity.id,
          type: "note",
          content: "Fliegt eine Cutlass Black.",
          noteTypeId: observation.id,
          classificationLevelId: secret.id,
          ...confirmation,
        },
        {
          citizenId: target.entity.id,
          type: "note",
          content: "Soll Schulden haben.",
          noteTypeId: rumour.id,
          classificationLevelId: secret.id,
          ...confirmation,
        },
      ],
    });
    await synchronizeSearchIndex();
    const client = await connectMcpClient(
      (await authorizeMcpClient(analyst.user)).accessToken,
    );

    const search = await callForContent(
      client,
      "search_citizens_and_organizations",
      { query: "komet" },
    );
    expect(search.hits).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: "citizen", id: target.entity.id }),
        expect.objectContaining({ type: "organization", id: organization.id }),
      ]),
    );

    const citizens = await callForContent(client, "list_citizens");
    expect(citizens.citizens).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: target.entity.id,
          handle: "komet-pilot",
        }),
      ]),
    );

    expect(
      await callForContent(client, "get_citizen", {
        citizen_id: target.entity.id,
      }),
    ).toMatchObject({
      handle: "komet-pilot",
      organization_memberships: [
        { organization: { id: organization.id, name: "Roter Komet" } },
      ],
    });

    expect(
      await callForContent(client, "get_organization", {
        organization_id: organization.id,
      }),
    ).toMatchObject({
      name: "Roter Komet",
      memberships: [
        { citizen: { id: target.entity.id, handle: "komet-pilot" } },
      ],
    });

    const notes = await callForContent(client, "list_citizen_notes", {
      citizen_id: target.entity.id,
    });
    expect(notes.notes).toEqual([
      expect.objectContaining({
        redacted: false,
        note_type: { id: observation.id, name: "Beobachtung" },
        content: "Fliegt eine Cutlass Black.",
      }),
    ]);
  });

  test("a citizen with ownPenaltyEntry;read and citizen;read lists only the own penalty entries", async ({
    prisma,
    authorizeMcpClient,
    connectMcpClient,
  }) => {
    const penalized = await createMcpCitizen(prisma, {
      handle: "mcp-verwarnter",
      // The app shows the own entries on the profile of the citizen
      permissionStrings: ["ownPenaltyEntry;read", "citizen;read"],
    });
    const withoutProfile = await createMcpCitizen(prisma, {
      handle: "mcp-ohne-profil",
      permissionStrings: ["ownPenaltyEntry;read"],
    });
    const other = await createCitizen(prisma, { handle: "mcp-anderer" });
    await prisma.penaltyEntry.createMany({
      data: [
        {
          citizenId: penalized.entity.id,
          points: 3,
          reason: "Zu spät zum Event",
        },
        { citizenId: other.entity.id, points: 5, reason: "Fremder Eintrag" },
      ],
    });
    const client = await connectMcpClient(
      (await authorizeMcpClient(penalized.user)).accessToken,
    );

    const ownEntries = await callForContent(client, "list_penalty_entries", {
      citizen_id: penalized.entity.id,
    });
    expect(ownEntries.entries).toEqual([
      expect.objectContaining({
        citizen: expect.objectContaining({ id: penalized.entity.id }),
        points: 3,
        reason: "Zu spät zum Event",
      }),
    ]);

    expect(await callForError(client, "list_penalty_entries")).toMatch(
      FORBIDDEN_RESULT,
    );

    const clientWithoutProfile = await connectMcpClient(
      (await authorizeMcpClient(withoutProfile.user)).accessToken,
    );
    expect(await clientWithoutProfile.listToolNames()).not.toContain(
      "list_penalty_entries",
    );
  });

  test("a ship owner lists the own ships, finds variants and reads the organization fleet", async ({
    prisma,
    authorizeMcpClient,
    connectMcpClient,
  }) => {
    const owner = await createMcpCitizen(prisma, {
      handle: "mcp-pilotin",
      permissionStrings: [
        // The page of the own ships needs it
        "ship;manage",
        "orgFleet;read",
        "organizationMembership;read",
      ],
    });
    const neighbour = await createMcpCitizen(prisma, {
      handle: "mcp-nachbar",
      permissionStrings: ["ship;read"],
    });
    await addCitizenToOrganization(prisma, owner);
    const { variant } = await createVariant(prisma, {
      manufacturerName: "Roberts Space Industries",
      seriesName: "Polaris",
      variantName: "Polaris",
    });
    const { variant: otherVariant } = await createVariant(prisma, {
      manufacturerName: "Aegis Dynamics",
      seriesName: "Avenger",
      variantName: "Avenger Titan",
    });
    await prisma.ship.createMany({
      data: [
        { ownerId: owner.entity.id, variantId: variant.id, name: "Nachtfalke" },
        { ownerId: neighbour.entity.id, variantId: otherVariant.id },
      ],
    });
    const client = await connectMcpClient(
      (await authorizeMcpClient(owner.user)).accessToken,
    );

    const myShips = await callForContent(client, "list_my_ships");
    expect(myShips.ships).toEqual([
      expect.objectContaining({
        name: "Nachtfalke",
        variant: expect.objectContaining({ id: variant.id, name: "Polaris" }),
      }),
    ]);

    const search = await callForContent(client, "search_ship_variants", {
      query: "Polaris",
    });
    expect(search.variants).toEqual([
      expect.objectContaining({ id: variant.id }),
    ]);

    const orgFleet = await callForContent(client, "list_org_fleet");
    expect(orgFleet).toMatchObject({ total_ships: 1, total_citizens: 1 });
    expect(orgFleet.fleet).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          variant: expect.objectContaining({ id: variant.id }),
          count: 1,
        }),
        expect.objectContaining({
          variant: expect.objectContaining({ id: otherVariant.id }),
          count: 0,
        }),
      ]),
    );

    const readerClient = await connectMcpClient(
      (await authorizeMcpClient(neighbour.user)).accessToken,
    );
    expect(await readerClient.listToolNames()).toContain(
      "search_ship_variants",
    );
    await expect(readerClient.callTool("list_my_ships")).rejects.toMatchObject({
      code: UNKNOWN_TOOL_ERROR_CODE,
    });
  });

  test("the wiki tools list, find and give as Markdown only the readable pages", async ({
    prisma,
    authorizeMcpClient,
    connectMcpClient,
    synchronizeSearchIndex,
  }) => {
    const reader = await createMcpCitizen(prisma, { handle: "mcp-leser" });
    const secretRole = await createRole(prisma, { name: "mcp-geheim" });
    const page = await createWikiPage(prisma, {
      title: "Sprungpunkte",
      visibility: WikiPageVisibilityChoice.Public,
      content: wikiDocument(
        wikiHeading(2, "Route nach Pyro"),
        wikiParagraph("Der Sprungpunkt liegt im Stanton-System."),
      ),
    });
    const secretPage = await createWikiPage(prisma, {
      title: "Geheimplan",
      visibility: WikiPageVisibilityChoice.Restricted,
      grants: [roleGrant(secretRole.id, AccessLevel.View)],
      content: wikiDocument(wikiParagraph("Ein geheimer Sprungpunkt.")),
    });
    await synchronizeSearchIndex();
    const client = await connectMcpClient(
      (await authorizeMcpClient(reader.user)).accessToken,
    );

    const list = await callForContent(client, "list_wiki_pages");
    expect(list.pages).toEqual([
      expect.objectContaining({ id: page.id, title: "Sprungpunkte" }),
    ]);

    const search = await callForContent(client, "search_wiki", {
      query: "Sprungpunkt",
    });
    expect(search.pages).toEqual([expect.objectContaining({ id: page.id })]);

    const contentSearch = await callForContent(client, "search", {
      query: "Sprungpunkt",
    });
    expect(contentSearch.hits).toEqual([
      expect.objectContaining({
        type: "wiki_page",
        id: page.id,
        path: `/app/wiki/${page.id}/${page.slug}`,
        preview: expect.stringContaining("**Sprungpunkt**"),
      }),
    ]);

    const wikiPage = await callForContent(client, "get_wiki_page", {
      page_id: page.id,
    });
    expect(wikiPage.title).toBe("Sprungpunkte");
    expect(wikiPage.markdown).toContain("## Route nach Pyro");
    expect(wikiPage.markdown).toContain(
      "Der Sprungpunkt liegt im Stanton-System.",
    );

    expect(
      await callForError(client, "get_wiki_page", { page_id: secretPage.id }),
    ).toMatch(NOT_FOUND_RESULT);
  });

  test("a participant reads only the visible events, and reads a lineup only while it is enabled", async ({
    prisma,
    authorizeMcpClient,
    connectMcpClient,
  }) => {
    const organizer = await createCitizen(prisma, {
      handle: "mcp-organisator",
    });
    const participant = await createMcpCitizen(prisma, {
      handle: "mcp-teilnehmer",
      permissionStrings: LINEUP_PERMISSIONS,
    });
    const convoy = await createAppEvent(prisma, {
      name: "Konvoi nach Pyro",
      createdById: organizer.entity.id,
      ...futureEvent(),
      lineupEnabled: true,
    });
    await prisma.eventPosition.create({
      data: { eventId: convoy.id, name: "Begleitjäger", order: 0 },
    });
    const briefing = await createAppEvent(prisma, {
      name: "Lagebesprechung",
      createdById: organizer.entity.id,
      ...futureEvent(),
    });
    const secretRole = await createRole(prisma);
    const raid = await createAppEvent(prisma, {
      name: "Geheimer Angriff",
      createdById: organizer.entity.id,
      ...futureEvent(),
      visibility: EventVisibility.RESTRICTED,
      visibilityRoleIds: [secretRole.id],
    });
    const client = await connectMcpClient(
      (await authorizeMcpClient(participant.user)).accessToken,
    );

    const events = await callForContent(client, "list_events");
    expect(events.events).toHaveLength(2);
    expect(events.events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: convoy.id, name: "Konvoi nach Pyro" }),
        expect.objectContaining({ id: briefing.id, name: "Lagebesprechung" }),
      ]),
    );
    expect(
      await callForError(client, "get_event", { event_id: raid.id }),
    ).toMatch(NOT_FOUND_RESULT);

    expect(
      await callForContent(client, "get_event", { event_id: convoy.id }),
    ).toMatchObject({
      name: "Konvoi nach Pyro",
      created_by: { id: organizer.entity.id, handle: "mcp-organisator" },
      owner: { id: organizer.entity.id, handle: "mcp-organisator" },
      managers: [],
      manager_role_ids: [],
      lineup_enabled: true,
      can_manage: false,
    });

    const lineup = await callForContent(client, "get_event_lineup", {
      event_id: convoy.id,
    });
    expect(lineup.positions).toEqual([
      expect.objectContaining({ name: "Begleitjäger", children: [] }),
    ]);

    expect(
      await callForError(client, "get_event_lineup", { event_id: briefing.id }),
    ).toMatch(FORBIDDEN_RESULT);
  });

  test("a citizen lists and reads only the visible tasks", async ({
    prisma,
    authorizeMcpClient,
    connectMcpClient,
  }) => {
    const creator = await createCitizen(prisma, { handle: "mcp-auftraggeber" });
    const worker = await createMcpCitizen(prisma, {
      handle: "mcp-auftragnehmer",
      permissionStrings: ["task;read"],
    });
    const secretRole = await createRole(prisma);
    const escort = await prisma.task.create({
      data: {
        title: "Frachter eskortieren",
        visibility: TaskVisibility.PUBLIC,
        rewardType: TaskRewardType.NEW_SILC,
        rewardSilcValue: 50,
        createdById: creator.entity.id,
        accessGrants: { create: ownerGrantRows(creator.entity.id) },
      },
    });
    const hiddenTask = await prisma.task.create({
      data: {
        title: "Geheimer Auftrag",
        visibility: TaskVisibility.PUBLIC,
        rewardType: TaskRewardType.TEXT,
        rewardTypeTextValue: "Ruhm und Ehre",
        createdById: creator.entity.id,
        accessGrants: { create: ownerGrantRows(creator.entity.id) },
        hiddenForOtherRoles: true,
        requiredRoles: { connect: { id: secretRole.id } },
      },
    });
    const client = await connectMcpClient(
      (await authorizeMcpClient(worker.user)).accessToken,
    );

    const tasks = await callForContent(client, "list_tasks");
    expect(tasks.tasks).toEqual([
      expect.objectContaining({ id: escort.id, title: "Frachter eskortieren" }),
    ]);

    expect(
      await callForContent(client, "get_task", { task_id: escort.id }),
    ).toMatchObject({
      title: "Frachter eskortieren",
      status: "open",
      reward: { type: "new_silc", value: 50 },
      created_by: { id: creator.entity.id, handle: "mcp-auftraggeber" },
      owner: { id: creator.entity.id, handle: "mcp-auftraggeber" },
      managers: [],
      manager_role_ids: [],
    });

    expect(
      await callForError(client, "get_task", { task_id: hiddenTask.id }),
    ).toMatch(NOT_FOUND_RESULT);
  });

  test("list_changelog_entries gives the MCP server entry as Markdown", async ({
    prisma,
    authorizeMcpClient,
    connectMcpClient,
  }) => {
    const citizen = await createMcpCitizen(prisma, { handle: "mcp-neugierig" });
    const client = await connectMcpClient(
      (await authorizeMcpClient(citizen.user)).accessToken,
    );
    const key = "2026-10-18-mcp-server";

    // The quarter of the entry and the maximum page size: without them, the
    // newer entries push the entry to the next page
    const list = (await callForContent(client, "list_changelog_entries", {
      quarter: "2026-q4",
      limit: 100,
    })) as {
      entries: {
        key: string;
        title: string;
        kind: string;
        apps: string[];
        markdown: string;
      }[];
    };
    const entry = list.entries.find((candidate) => candidate.key === key);
    expect(entry).toMatchObject({
      title: "MCP-Server für KI-Clients",
      kind: "new",
      apps: ["ai-agents"],
    });
    expect(entry?.markdown).toContain("/app/ai-agents");
  });
});
