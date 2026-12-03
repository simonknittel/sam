import { expectAuditEvents } from "../fixtures/audit";
import { createMcpCitizen } from "../fixtures/factories";
import {
  callForContent,
  callForError,
  NOT_FOUND_RESULT,
  VALIDATION_RESULT,
} from "../fixtures/mcp-client";
import { expect, test } from "../fixtures/test";

const PATCH_MANAGER_PERMISSIONS = ["gamePatch;manage"];

const WRITE_TOOL_NAMES = [
  "create_game_patch",
  "update_game_patch",
  "delete_game_patch",
];

test.describe("the game patch tools of the MCP server", () => {
  test("a patch manager creates, lists, changes and deletes a patch, and a different citizen gets only the list", async ({
    prisma,
    authorizeMcpClient,
    connectMcpClient,
  }) => {
    const manager = await createMcpCitizen(prisma, {
      handle: "mcp-patch-verwalterin",
      permissionStrings: PATCH_MANAGER_PERMISSIONS,
    });
    const pilot = await createMcpCitizen(prisma, { handle: "mcp-pilot" });
    const managerClient = await connectMcpClient(
      (await authorizeMcpClient(manager.user)).accessToken,
    );

    const older = await callForContent(managerClient, "create_game_patch", {
      version: "4.11",
      released_at: "2026-10-10T17:00:00+02:00",
      is_wipe: true,
    });
    expect(older).toEqual({
      id: expect.any(String),
      version: "4.11",
      name: null,
      released_at: "2026-10-10T15:00:00.000Z",
      is_wipe: true,
    });
    // A time without an offset is a time of Europe/Berlin
    const newer = await callForContent(managerClient, "create_game_patch", {
      version: "4.12",
      name: "Vanduul Incursion",
      released_at: "2026-11-22T16:00:00",
    });
    expect(newer).toMatchObject({
      version: "4.12",
      name: "Vanduul Incursion",
      released_at: "2026-11-22T15:00:00.000Z",
      is_wipe: false,
    });
    expect(
      await callForError(managerClient, "create_game_patch", {
        version: "4.12",
        released_at: "2026-11-23T16:00:00+01:00",
      }),
    ).toMatch(VALIDATION_RESULT);

    expect(
      await callForContent(managerClient, "update_game_patch", {
        game_patch_id: newer.id,
        version: "4.12.1",
        name: "",
        is_wipe: true,
      }),
    ).toMatchObject({ version: "4.12.1", name: null, is_wipe: true });

    const pilotClient = await connectMcpClient(
      (await authorizeMcpClient(pilot.user)).accessToken,
    );
    // The oldest release first
    expect(await callForContent(pilotClient, "list_game_patches")).toEqual({
      patches: [
        older,
        {
          id: newer.id,
          version: "4.12.1",
          name: null,
          released_at: "2026-11-22T15:00:00.000Z",
          is_wipe: true,
        },
      ],
      next_cursor: null,
    });
    const pilotToolNames = await pilotClient.listToolNames();
    expect(pilotToolNames).toContain("list_game_patches");
    for (const toolName of WRITE_TOOL_NAMES)
      expect(pilotToolNames).not.toContain(toolName);
    expect(await managerClient.listToolNames()).toEqual(
      expect.arrayContaining(WRITE_TOOL_NAMES),
    );

    expect(
      await callForContent(managerClient, "delete_game_patch", {
        game_patch_id: older.id,
      }),
    ).toEqual(older);
    expect(
      await callForError(managerClient, "delete_game_patch", {
        game_patch_id: older.id,
      }),
    ).toMatch(NOT_FOUND_RESULT);
    expect(
      await prisma.gamePatch.findMany({ select: { version: true } }),
    ).toEqual([{ version: "4.12.1" }]);

    await expectAuditEvents(prisma, [
      "GAME_PATCH_CREATED",
      "GAME_PATCH_UPDATED",
      "GAME_PATCH_DELETED",
      "GAME_PATCHES_LISTED",
    ]);
    expect(
      await prisma.auditEvent.findMany({
        where: { type: "GAME_PATCH_UPDATED" },
        select: { createdById: true },
      }),
    ).toEqual([{ createdById: manager.user.id }]);
  });
});
