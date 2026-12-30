import { prisma } from "@sam-monorepo/database";
import { OAuthProviderRecordKind } from "@sam-monorepo/database/client";
import { beforeEach, expect, test } from "vitest";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import {
  consumeProviderRecord,
  findProviderRecord,
  saveProviderRecord,
} from "./providerRecords.js";

let grantId: string;

const atSecond = (second: number) =>
  createTestApplicationContext({
    now: new Date(TEST_NOW.getTime() + second * 1000),
  }).context;

const refreshToken = (identifier: string) => ({
  kind: OAuthProviderRecordKind.RefreshToken,
  identifier,
});

const saveRefreshToken = (identifier: string, second: number) =>
  saveProviderRecord(atSecond(second), {
    ...refreshToken(identifier),
    payload: { scope: "mcp" },
    uid: null,
    grantId,
    expiresAt: new Date(TEST_NOW.getTime() + 60 * 60 * 1000),
  });

/**
 * The client refreshes, and the authentication service makes the replacement
 */
const refresh = async (from: string, to: string, second: number) => {
  const isAccepted = await consumeProviderRecord(
    atSecond(second),
    refreshToken(from),
  );
  if (isAccepted) await saveRefreshToken(to, second);

  return isAccepted;
};

beforeEach(async () => {
  await truncateAllTables();
  const user = await prisma.user.create({ data: {} });
  ({ id: grantId } = await prisma.oAuthGrant.create({
    data: {
      userId: user.id,
      clientId: "https://client.example.com/metadata",
      clientName: "Client",
      redirectHost: "client.example.com",
      scope: "mcp",
      resource: "https://api.example.com/mcp",
    },
  }));
  await saveRefreshToken("first", 0);
});

test("the table does not contain the identifier", async () => {
  const [record] = await prisma.oAuthProviderRecord.findMany();

  expect(JSON.stringify(record)).not.toContain("first");
  expect(await findProviderRecord(atSecond(0), refreshToken("first"))).toEqual({
    payload: { scope: "mcp" },
    isConsumed: false,
  });
  expect(
    await findProviderRecord(atSecond(0), {
      kind: OAuthProviderRecordKind.AuthorizationCode,
      identifier: "first",
    }),
  ).toBeNull();
});

test("only one of two parallel requests can use a refresh token", async () => {
  const results = await Promise.all([
    consumeProviderRecord(atSecond(10), refreshToken("first")),
    consumeProviderRecord(atSecond(10), refreshToken("first")),
  ]);

  expect(results.toSorted()).toEqual([false, true]);
});

test("a client that lost the answer can refresh once more, and the lost replacement is then used", async () => {
  expect(await refresh("first", "lost", 10)).toBe(true);
  expect(
    await findProviderRecord(atSecond(20), refreshToken("first")),
  ).toMatchObject({ isConsumed: false });

  expect(await refresh("first", "second", 20)).toBe(true);

  expect(await refresh("lost", "stolen", 25)).toBe(false);
  expect(await refresh("first", "stolen", 25)).toBe(false);
  expect(await refresh("second", "third", 30)).toBe(true);
});

test("there is no second try after the use of the replacement or after the grace time", async () => {
  await refresh("first", "second", 10);
  await refresh("second", "third", 20);

  expect(await refresh("first", "stolen", 25)).toBe(false);
  expect(await refresh("third", "fourth", 30)).toBe(true);
  expect(await refresh("third", "stolen", 91)).toBe(false);
  expect(
    await findProviderRecord(atSecond(91), refreshToken("third")),
  ).toMatchObject({ isConsumed: true });
});

test("a code has no second try", async () => {
  const code = {
    kind: OAuthProviderRecordKind.AuthorizationCode,
    identifier: "code",
  };
  await saveProviderRecord(atSecond(0), {
    ...code,
    payload: {},
    uid: null,
    grantId,
    expiresAt: TEST_NOW,
  });

  expect(await consumeProviderRecord(atSecond(1), code)).toBe(true);
  expect(await consumeProviderRecord(atSecond(1), code)).toBe(false);
});
