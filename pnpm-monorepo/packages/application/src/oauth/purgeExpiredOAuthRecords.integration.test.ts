import { prisma } from "@sam-monorepo/database";
import {
  OAuthProviderRecordKind,
  UserRole,
} from "@sam-monorepo/database/client";
import { AuditEventType } from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { purgeExpiredOAuthRecords } from "./purgeExpiredOAuthRecords.js";

const ONE_MINUTE_IN_MILLISECONDS = 60 * 1000;
const ONE_DAY_IN_MILLISECONDS = 24 * 60 * ONE_MINUTE_IN_MILLISECONDS;

const minutesFromNow = (minutes: number) =>
  new Date(TEST_NOW.getTime() + minutes * ONE_MINUTE_IN_MILLISECONDS);

const CLIENT = {
  clientId: "https://client.example.com/metadata",
  scope: "mcp",
  resource: "https://sam-api.example.com/mcp",
};

let userId: string;
let hashSequence = 0;

const createGrant = async ({
  createdAt = minutesFromNow(-60),
  ...data
}: {
  readonly userId?: string;
  readonly createdAt?: Date;
  readonly revokedAt?: Date;
  readonly adminModeEnabledAt?: Date;
} = {}) =>
  prisma.oAuthGrant.create({
    data: {
      ...CLIENT,
      userId,
      clientName: "Client",
      redirectHost: "client.example.com",
      createdAt,
      ...data,
    },
  });

const createRecord = (
  grantId: string,
  {
    kind = OAuthProviderRecordKind.RefreshToken,
    ...data
  }: {
    readonly kind?: OAuthProviderRecordKind;
    readonly expiresAt: Date;
    readonly consumedAt?: Date;
  },
) =>
  prisma.oAuthProviderRecord.create({
    data: {
      idHash: `record-${hashSequence++}`,
      kind,
      payload: {},
      grantId,
      ...data,
    },
  });

const findGrantIds = async () =>
  (await prisma.oAuthGrant.findMany({ select: { id: true } }))
    .map(({ id }) => id)
    .toSorted();

beforeEach(async () => {
  await truncateAllTables();
  ({ id: userId } = await prisma.user.create({ data: {} }));
});

test("deletes the expired records and the grants without a record", async () => {
  const connectedGrant = await createGrant({
    createdAt: new Date(TEST_NOW.getTime() - 40 * ONE_DAY_IN_MILLISECONDS),
  });
  await createRecord(connectedGrant.id, {
    expiresAt: minutesFromNow(-60),
    consumedAt: new Date(TEST_NOW.getTime() - 31 * ONE_DAY_IN_MILLISECONDS),
  });
  const { idHash: usedTokenHash } = await createRecord(connectedGrant.id, {
    expiresAt: minutesFromNow(60),
    consumedAt: minutesFromNow(-60),
  });
  const { idHash: currentTokenHash } = await createRecord(connectedGrant.id, {
    expiresAt: new Date(TEST_NOW.getTime() + ONE_DAY_IN_MILLISECONDS),
  });

  // The client did not redeem the code
  const abandonedGrant = await createGrant();
  await createRecord(abandonedGrant.id, {
    kind: OAuthProviderRecordKind.AuthorizationCode,
    expiresAt: minutesFromNow(-50),
  });

  await createGrant({ revokedAt: minutesFromNow(-30) });

  // The user gave the consent a moment ago
  const pendingGrant = await createGrant({ createdAt: minutesFromNow(-1) });

  const { context, auditEvents } = createTestApplicationContext();

  expect(await purgeExpiredOAuthRecords(context)).toEqual({
    recordCount: 2,
    grantCount: 2,
    adminModeResetCount: 0,
  });

  expect(await findGrantIds()).toEqual(
    [connectedGrant.id, pendingGrant.id].toSorted(),
  );
  expect(
    (await prisma.oAuthProviderRecord.findMany({ select: { idHash: true } }))
      .map(({ idHash }) => idHash)
      .toSorted(),
  ).toEqual([usedTokenHash, currentTokenHash].toSorted());
  expect(auditEvents).toEqual([
    {
      type: AuditEventType.OAUTH_RECORDS_PURGED_V2,
      data: { recordCount: 2, grantCount: 2 },
      createdById: null,
    },
  ]);
});

test("keeps a grant without a record when the system log has an entry of it", async () => {
  const activeGrant = await createGrant();
  await prisma.auditEvent.create({
    data: {
      type: AuditEventType.TASK_READ,
      data: {},
      oauthGrantId: activeGrant.id,
    },
  });
  await createGrant();

  expect(
    await purgeExpiredOAuthRecords(createTestApplicationContext().context),
  ).toMatchObject({ grantCount: 1 });
  expect(await findGrantIds()).toEqual([activeGrant.id]);
});

test("turns off the admin mode of the grants of users who are not admins anymore", async () => {
  const { id: adminId } = await prisma.user.create({
    data: { role: UserRole.ADMIN },
  });
  const createConnectedGrant = async (grantUserId: string) => {
    const grant = await createGrant({
      userId: grantUserId,
      adminModeEnabledAt: minutesFromNow(-60),
    });
    await createRecord(grant.id, {
      expiresAt: new Date(TEST_NOW.getTime() + ONE_DAY_IN_MILLISECONDS),
    });
    return grant;
  };
  // The user of `userId` was an admin when they enabled the admin mode
  const demotedGrant = await createConnectedGrant(userId);
  const adminGrant = await createConnectedGrant(adminId);

  const { context, auditEvents } = createTestApplicationContext();

  const output = await purgeExpiredOAuthRecords(context);

  expect(output.adminModeResetCount).toBe(1);
  const readAdminMode = async (grantId: string) =>
    (
      await prisma.oAuthGrant.findUniqueOrThrow({
        where: { id: grantId },
        select: { adminModeEnabledAt: true },
      })
    ).adminModeEnabledAt;
  expect(await readAdminMode(demotedGrant.id)).toBeNull();
  expect(await readAdminMode(adminGrant.id)).toEqual(minutesFromNow(-60));
  expect(auditEvents).toEqual([
    {
      type: AuditEventType.OAUTH_GRANT_ADMIN_MODE_UPDATED,
      data: {
        grantId: demotedGrant.id,
        clientId: CLIENT.clientId,
        enabled: false,
      },
      createdById: null,
    },
  ]);
});
