import { createMcpCitizen } from "../fixtures/factories";
import {
  callForContent,
  callForError,
  VALIDATION_RESULT,
} from "../fixtures/mcp-client";
import { expect, test } from "../fixtures/test";

test.describe("the statistics tools of the MCP server", () => {
  test("a statistics call writes its read with the arguments, and a failed call writes none", async ({
    prisma,
    authorizeMcpClient,
    connectMcpClient,
  }) => {
    const analyst = await createMcpCitizen(prisma, {
      handle: "mcp-statistik-leser",
      permissionStrings: ["globalStatistics;read"],
    });

    const client = await connectMcpClient(
      (await authorizeMcpClient(analyst.user)).accessToken,
    );
    expect(await client.listToolNames()).toEqual(
      expect.arrayContaining(["get_statistic", "list_statistics"]),
    );

    expect(
      await callForError(client, "get_statistic", {
        key: "logins",
        ids: [analyst.entity.id],
      }),
    ).toMatch(VALIDATION_RESULT);

    expect(await callForContent(client, "list_statistics")).toMatchObject({
      first_day: "2025-12-02",
    });

    const logins = { key: "logins", from: "2026-01-15", to: "2026-01-16" };
    await callForContent(client, "get_statistic", logins);

    // The failed call came first, thus its read would be in place by now
    await expect
      .poll(() =>
        prisma.auditEvent.findMany({
          where: {
            createdById: analyst.user.id,
            type: { in: ["STATISTICS_LISTED", "STATISTIC_READ"] },
          },
          orderBy: { createdAt: "asc" },
          select: { type: true, data: true, triggeredViaMcp: true },
        }),
      )
      .toEqual([
        {
          type: "STATISTICS_LISTED",
          data: { arguments: {} },
          triggeredViaMcp: true,
        },
        {
          type: "STATISTIC_READ",
          data: { arguments: { ...logins, series_limit: 15 } },
          triggeredViaMcp: true,
        },
      ]);
  });
});
