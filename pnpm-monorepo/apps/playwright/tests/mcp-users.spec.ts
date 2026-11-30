import type { User } from "@sam-monorepo/database/client";
import {
  createCitizen,
  createMcpCitizen,
  redactedEmailOf,
} from "../fixtures/factories";
import { minutesAgo } from "../fixtures/log-analyzer";
import {
  callForContent,
  callForError,
  NOT_FOUND_RESULT,
  VALIDATION_RESULT,
} from "../fixtures/mcp-client";
import { expect, test } from "../fixtures/test";

const BANNED_TEAMSPEAK_ID = "mcpTeamspeakKennung";

const usersWithIds = (...users: readonly User[]) => ({
  users: users.map((user) => ({ id: user.id })),
});

test.describe("the user tools of the MCP server", () => {
  test("list_users gives the users with redacted email addresses, the newest first, the filters narrow them, a cursor pages through them, and get_user gives one user", async ({
    prisma,
    authorizeMcpClient,
    connectMcpClient,
  }) => {
    const viewer = await createMcpCitizen(prisma, {
      handle: "mcp-nutzer-leser",
      permissionStrings: ["user;read"],
    });
    const banned = await createCitizen(prisma, {
      handle: "mcp-nutzer-gesperrt",
    });
    const newcomer = await createCitizen(prisma, { handle: "mcp-nutzer-neu" });
    await prisma.user.update({
      where: { id: viewer.user.id },
      data: { createdAt: minutesAgo(30) },
    });
    await prisma.citizen.update({
      where: { id: banned.entity.id },
      data: { teamspeakId: BANNED_TEAMSPEAK_ID },
    });
    const bannedUser = await prisma.user.update({
      where: { id: banned.user.id },
      data: {
        createdAt: minutesAgo(20),
        bannedAt: minutesAgo(15),
        bannedReason: "Spam",
        bannedById: viewer.entity.id,
      },
    });
    await prisma.user.update({
      where: { id: newcomer.user.id },
      data: { createdAt: minutesAgo(10) },
    });
    const client = await connectMcpClient(
      (await authorizeMcpClient(viewer.user)).accessToken,
    );

    expect(await client.listToolNames()).toEqual(
      expect.arrayContaining(["get_user", "list_users"]),
    );

    const allUsers = await callForContent(client, "list_users");
    expect(allUsers).toMatchObject({
      ...usersWithIds(newcomer.user, banned.user, viewer.user),
      next_cursor: null,
    });
    expect(JSON.stringify(allUsers)).not.toContain("@example.com");

    const bannedOutput = {
      id: banned.user.id,
      name: "mcp-nutzer-gesperrt",
      email: redactedEmailOf(banned.user),
      email_verified_at: banned.user.emailVerified?.toISOString(),
      created_at: bannedUser.createdAt?.toISOString(),
      role: "user",
      discord_id: banned.entity.discordId,
      discord_two_factor_enabled: true,
      citizen: { id: banned.entity.id, handle: "mcp-nutzer-gesperrt" },
      ban: {
        banned_at: bannedUser.bannedAt?.toISOString(),
        reason: "Spam",
        banned_by: { id: viewer.entity.id, handle: "mcp-nutzer-leser" },
      },
    };
    expect(
      await callForContent(client, "get_user", { user_id: banned.user.id }),
    ).toEqual({ ...bannedOutput, client: null });
    expect(
      await callForContent(client, "list_users", { query: "GESPERRT" }),
    ).toEqual({ users: [bannedOutput], next_cursor: null });
    expect(
      await callForContent(client, "list_users", {
        query: BANNED_TEAMSPEAK_ID,
      }),
    ).toEqual({ users: [], next_cursor: null });

    expect(
      await callForContent(client, "list_users", { ban_status: "banned" }),
    ).toMatchObject(usersWithIds(banned.user));
    expect(
      await callForContent(client, "list_users", { ban_status: "active" }),
    ).toMatchObject(usersWithIds(newcomer.user, viewer.user));

    const firstPage = await callForContent(client, "list_users", { limit: 2 });
    expect(firstPage).toMatchObject(usersWithIds(newcomer.user, banned.user));
    expect(firstPage.next_cursor).toEqual(expect.any(String));
    expect(
      await callForContent(client, "list_users", {
        limit: 2,
        cursor: firstPage.next_cursor,
      }),
    ).toMatchObject({ ...usersWithIds(viewer.user), next_cursor: null });
    expect(
      await callForError(client, "list_users", { cursor: "not-a-cursor" }),
    ).toMatch(VALIDATION_RESULT);

    expect(
      await callForError(client, "get_user", {
        user_id: "clxxxxxxxxxxxxxxxxxxxxxxx",
      }),
    ).toMatch(NOT_FOUND_RESULT);

    await expect
      .poll(() =>
        prisma.auditEvent.findMany({
          where: { type: "USER_READ", createdById: viewer.user.id },
          select: { triggeredViaMcp: true, data: true },
        }),
      )
      .toEqual([
        {
          triggeredViaMcp: true,
          data: { arguments: { user_id: banned.user.id } },
        },
      ]);
  });
});
