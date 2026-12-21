import { randomUUID } from "node:crypto";
import { expectAuditEvents } from "../fixtures/audit";
import { createCitizen, createMcpCitizen } from "../fixtures/factories";
import {
  callForContent,
  callForError,
  CONFLICT_RESULT,
  FORBIDDEN_RESULT,
  NOT_FOUND_RESULT,
  VALIDATION_RESULT,
} from "../fixtures/mcp-client";
import { expect, test } from "../fixtures/test";

const GAME_MFD_PERMISSIONS = ["remoteControlProgram;use"];

const createFuelWidget = (fields: Readonly<Record<string, unknown>> = {}) => ({
  id: randomUUID(),
  type: "fuel",
  x: 0,
  y: 0,
  width: 4,
  height: 2,
  label: null,
  ...fields,
});

const createDocument = (...widgets: readonly object[]) => ({
  version: 1,
  pages: [
    {
      id: randomUUID(),
      name: "Pilot",
      columns: 12,
      rows: 8,
      situations: [],
      widgets,
    },
  ],
});

test.describe("the Game MFD tools of the MCP server", () => {
  test("the owner creates, changes, shares and deletes a dashboard, and a viewer only uses and duplicates it", async ({
    prisma,
    authorizeMcpClient,
    connectMcpClient,
  }) => {
    const owner = await createMcpCitizen(prisma, {
      handle: "mcp-mfd-besitzerin",
      permissionStrings: GAME_MFD_PERMISSIONS,
    });
    const viewer = await createMcpCitizen(prisma, {
      handle: "mcp-mfd-pilot",
      permissionStrings: GAME_MFD_PERMISSIONS,
    });
    const ownerClient = await connectMcpClient(
      (await authorizeMcpClient(owner.user)).accessToken,
    );
    const viewerClient = await connectMcpClient(
      (await authorizeMcpClient(viewer.user)).accessToken,
    );

    // The error tells the widget and the rule
    const narrowWidget = createFuelWidget({ width: 1 });
    const widgetError = await callForError(
      ownerClient,
      "create_game_mfd_dashboard",
      { name: "Pilot", document: createDocument(narrowWidget) },
    );
    expect(widgetError).toMatch(VALIDATION_RESULT);
    expect(widgetError).toContain(
      `document.pages.0.widgets.0.width (fuel widget ${narrowWidget.id} on the page "Pilot")`,
    );

    const document = createDocument(
      createFuelWidget({ accent_color: "amber" }),
    );
    const created = await callForContent(
      ownerClient,
      "create_game_mfd_dashboard",
      { name: "Pilot", document },
    );
    const dashboardId = created.id;
    const updated = await callForContent(
      ownerClient,
      "update_game_mfd_dashboard",
      {
        dashboard_id: dashboardId,
        expected_updated_at: created.updated_at,
        spacing: "small",
      },
    );
    expect(
      await callForError(ownerClient, "update_game_mfd_dashboard", {
        dashboard_id: dashboardId,
        expected_updated_at: created.updated_at,
        name: "Kampf",
      }),
    ).toMatch(CONFLICT_RESULT);

    expect(
      await callForError(viewerClient, "get_game_mfd_dashboard", {
        dashboard_id: dashboardId,
      }),
    ).toMatch(NOT_FOUND_RESULT);
    await callForContent(ownerClient, "update_game_mfd_dashboard_shares", {
      dashboard_id: dashboardId,
      action: "add",
      everyone: true,
    });
    expect(
      await callForContent(viewerClient, "get_game_mfd_dashboard", {
        dashboard_id: dashboardId,
      }),
    ).toMatchObject({
      name: "Pilot",
      spacing: "small",
      document,
      owner: { id: owner.entity.id },
      shares: { everyone: true, citizens: [], role_ids: [] },
      can_manage: false,
      updated_at: updated.updated_at,
    });
    expect(
      await callForError(viewerClient, "delete_game_mfd_dashboard", {
        dashboard_id: dashboardId,
      }),
    ).toMatch(FORBIDDEN_RESULT);

    const copy = await callForContent(
      viewerClient,
      "duplicate_game_mfd_dashboard",
      { source_dashboard_id: dashboardId, name: "Kopie" },
    );
    await callForContent(ownerClient, "delete_game_mfd_dashboard", {
      dashboard_id: dashboardId,
    });
    expect(
      await callForContent(viewerClient, "list_game_mfd_dashboards"),
    ).toMatchObject({
      dashboards: [{ id: copy.id, name: "Kopie", relation: "own" }],
      next_cursor: null,
    });

    await expectAuditEvents(prisma, [
      "GAME_MFD_DASHBOARD_CREATED",
      "GAME_MFD_DASHBOARD_UPDATED",
      "ACCESS_GRANTS_REPLACED",
      "GAME_MFD_DASHBOARD_READ",
      "GAME_MFD_DASHBOARD_DUPLICATED",
      "GAME_MFD_DASHBOARD_DELETED",
      "GAME_MFD_DASHBOARDS_LISTED",
    ]);
  });

  test("an agent creates a dashboard with a group widget, but not with an unknown citizen", async ({
    prisma,
    authorizeMcpClient,
    connectMcpClient,
  }) => {
    const owner = await createMcpCitizen(prisma, {
      handle: "mcp-mfd-staffel",
      permissionStrings: GAME_MFD_PERMISSIONS,
    });
    const wingman = await createCitizen(prisma, { handle: "mcp-mfd-wingman" });
    const client = await connectMcpClient(
      (await authorizeMcpClient(owner.user)).accessToken,
    );
    const createGroupWidget = (citizenIds: readonly string[]) => ({
      id: randomUUID(),
      type: "group",
      x: 0,
      y: 0,
      width: 6,
      height: 4,
      label: null,
      source: "selection",
      citizen_ids: citizenIds,
      includes_viewer: true,
      layout: "cards",
      cells: [
        { kind: "gauge", field_id: "health", display: "bar" },
        { kind: "action", action_name: "v_lights", hold_milliseconds: null },
      ],
      has_all_keys: true,
    });

    const unknownWidget = createGroupWidget(["unknowncitizen"]);
    const citizenError = await callForError(
      client,
      "create_game_mfd_dashboard",
      { name: "Staffel", document: createDocument(unknownWidget) },
    );
    expect(citizenError).toMatch(VALIDATION_RESULT);
    expect(citizenError).toContain(
      `document.pages.0.widgets.0.citizen_ids.0 (group widget ${unknownWidget.id} on the page "Pilot")`,
    );

    const document = createDocument(createGroupWidget([wingman.entity.id]));
    const created = await callForContent(client, "create_game_mfd_dashboard", {
      name: "Staffel",
      document,
    });
    expect(
      await callForContent(client, "get_game_mfd_dashboard", {
        dashboard_id: created.id,
      }),
    ).toMatchObject({ document });
  });
});
