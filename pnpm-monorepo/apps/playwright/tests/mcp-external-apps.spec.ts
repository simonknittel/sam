import { expectAuditEvents } from "../fixtures/audit";
import { createMcpCitizen } from "../fixtures/factories";
import {
  callForContent,
  callForError,
  NOT_FOUND_RESULT,
  VALIDATION_RESULT,
} from "../fixtures/mcp-client";
import { expect, test } from "../fixtures/test";

const WRITE_TOOL_NAMES = [
  "create_external_app",
  "update_external_app",
  "update_external_app_access",
  "delete_external_app",
];

test.describe("the external app tools of the MCP server", () => {
  test("a manager creates, changes, restricts and deletes an app, and a different citizen sees only the apps that they can open", async ({
    prisma,
    authorizeMcpClient,
    connectMcpClient,
  }) => {
    const manager = await createMcpCitizen(prisma, {
      handle: "mcp-app-verwalterin",
      permissionStrings: ["externalApp;manage"],
    });
    const pilot = await createMcpCitizen(prisma, { handle: "mcp-pilot" });
    const managerClient = await connectMcpClient(
      (await authorizeMcpClient(manager.user)).accessToken,
    );
    const pilotClient = await connectMcpClient(
      (await authorizeMcpClient(pilot.user)).accessToken,
    );

    const pilotToolNames = await pilotClient.listToolNames();
    expect(pilotToolNames).toContain("list_external_apps");
    for (const toolName of WRITE_TOOL_NAMES)
      expect(pilotToolNames).not.toContain(toolName);
    expect(await managerClient.listToolNames()).toEqual(
      expect.arrayContaining(WRITE_TOOL_NAMES),
    );

    const created = await callForContent(managerClient, "create_external_app", {
      name: "Erzbörse",
      icon: "chart",
      is_published: true,
      iframe: {
        pages: [{ slug: "", title: "Börse", url: "https://erz.test/" }],
      },
    });
    expect(created).toMatchObject({
      name: "Erzbörse",
      slug: "erzboerse",
      url: expect.stringMatching(/\/app\/external\/erzboerse$/),
      is_published: true,
      settings: { visibility: { everyone: true }, iframe: { token: null } },
    });
    expect(
      await callForError(managerClient, "create_external_app", {
        name: "erzbörse",
        icon: "chart",
      }),
    ).toMatch(VALIDATION_RESULT);

    expect(
      await callForContent(managerClient, "update_external_app", {
        external_app_id: created.id,
        description: "Aktuelle Preise für Erze",
        iframe: {
          token: {
            audience: "https://erz.test",
            permission_resources: ["event"],
          },
        },
      }),
    ).toMatchObject({
      description: "Aktuelle Preise für Erze",
      settings: {
        iframe: {
          token: {
            audience: "https://erz.test",
            permission_resources: ["event"],
          },
          pages: [{ url: "https://erz.test/" }],
        },
      },
    });

    // The settings are only for the managers and the team
    expect(await callForContent(pilotClient, "list_external_apps")).toEqual({
      external_apps: [
        expect.objectContaining({
          id: created.id,
          can_edit: false,
          can_manage: false,
          settings: null,
        }),
      ],
      next_cursor: null,
    });

    expect(
      await callForContent(managerClient, "update_external_app_access", {
        external_app_id: created.id,
        action: "remove",
        everyone: true,
      }),
    ).toMatchObject({ settings: { visibility: { everyone: false } } });
    expect(await callForContent(pilotClient, "list_external_apps")).toEqual({
      external_apps: [],
      next_cursor: null,
    });

    expect(
      await callForContent(managerClient, "update_external_app_access", {
        external_app_id: created.id,
        action: "add",
        team_citizen_ids: [pilot.entity.id],
      }),
    ).toMatchObject({ team: [{ id: pilot.entity.id, handle: "mcp-pilot" }] });
    expect(
      await callForContent(pilotClient, "list_external_apps"),
    ).toMatchObject({
      external_apps: [{ can_edit: true, can_manage: false }],
    });

    expect(
      await callForContent(managerClient, "delete_external_app", {
        external_app_id: created.id,
      }),
    ).toEqual({ id: created.id, name: "Erzbörse" });
    expect(
      await callForError(managerClient, "delete_external_app", {
        external_app_id: created.id,
      }),
    ).toMatch(NOT_FOUND_RESULT);

    await expectAuditEvents(prisma, [
      "EXTERNAL_APP_CREATED",
      "EXTERNAL_APP_UPDATED",
      "EXTERNAL_APP_DELETED",
      "EXTERNAL_APPS_LISTED",
      "ACCESS_GRANTS_REPLACED",
    ]);
  });
});
