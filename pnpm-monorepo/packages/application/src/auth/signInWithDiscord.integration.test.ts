import { prisma } from "@sam-monorepo/database";
import { AuditEventType } from "@sam-monorepo/domain";
import { beforeEach, expect, test, vi } from "vitest";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import {
  DiscordSignInOutcome,
  DiscordSignInRefusal,
  recordDiscordSignIn,
  signInWithDiscord,
  type DiscordSignInProfile,
} from "./signInWithDiscord.js";

const DISCORD_ID = "100000000000000001";

const PROFILE: DiscordSignInProfile = {
  id: DISCORD_ID,
  email: "New@Example.com",
  avatarHash: "abc",
  twoFactorEnabled: true,
};

const readGuildMember = async () => ({ avatarUrl: null });

const createUser = async (data: {
  readonly bannedAt?: Date;
  readonly discordTwoFactorEnabled?: boolean;
}) => {
  const user = await prisma.user.create({
    data: {
      email: "old@example.com",
      ...data,
      accounts: {
        create: {
          type: "oauth",
          provider: "discord",
          providerAccountId: DISCORD_ID,
        },
      },
      sessions: { create: { sessionToken: "older", expires: TEST_NOW } },
    },
  });

  return user.id;
};

beforeEach(async () => {
  await truncateAllTables();
});

test("a login updates the user, and ends the older sessions when it confirms the two-factor authentication for the first time", async () => {
  const userId = await createUser({ discordTwoFactorEnabled: false });
  const { context } = createTestApplicationContext();

  expect(
    await signInWithDiscord(context, { profile: PROFILE, readGuildMember }),
  ).toEqual({ outcome: DiscordSignInOutcome.KnownUser, userId });

  expect(
    await prisma.user.findUniqueOrThrow({ where: { id: userId } }),
  ).toMatchObject({
    email: "new@example.com",
    image: `https://cdn.discordapp.com/avatars/${DISCORD_ID}/abc.webp`,
    discordTwoFactorEnabled: true,
  });
  expect(await prisma.session.count()).toBe(0);
});

test("a later login keeps the older sessions", async () => {
  await createUser({ discordTwoFactorEnabled: true });
  const { context } = createTestApplicationContext();

  await signInWithDiscord(context, { profile: PROFILE, readGuildMember });

  expect(await prisma.session.count()).toBe(1);
});

test("a banned user is refused before Discord gets a request, and the system log shows it", async () => {
  const userId = await createUser({ bannedAt: TEST_NOW });
  const { context, auditEvents } = createTestApplicationContext();
  const readMember = vi.fn(readGuildMember);

  expect(
    await signInWithDiscord(context, {
      profile: PROFILE,
      readGuildMember: readMember,
    }),
  ).toEqual({
    outcome: DiscordSignInOutcome.Refused,
    refusal: DiscordSignInRefusal.UserBanned,
  });

  expect(readMember).not.toHaveBeenCalled();
  expect(auditEvents).toEqual([
    {
      type: AuditEventType.USER_LOGIN_BLOCKED,
      data: { userId },
      createdById: userId,
    },
  ]);
});

test.each([
  {
    name: "an account without an email address",
    profile: { ...PROFILE, email: null },
    readMember: readGuildMember,
    refusal: DiscordSignInRefusal.DiscordEmailMissing,
  },
  {
    name: "an account outside of the guild",
    profile: PROFILE,
    readMember: async () => null,
    refusal: DiscordSignInRefusal.NotGuildMember,
  },
  {
    name: "a login during an outage of Discord",
    profile: PROFILE,
    readMember: async () => {
      throw new Error("timeout");
    },
    refusal: DiscordSignInRefusal.DiscordUnavailable,
  },
])(
  "$name is refused, and the user does not change",
  async ({ profile, readMember, refusal }) => {
    const userId = await createUser({});
    const { context } = createTestApplicationContext();

    expect(
      await signInWithDiscord(context, {
        profile,
        readGuildMember: readMember,
      }),
    ).toEqual({ outcome: DiscordSignInOutcome.Refused, refusal });

    expect(
      await prisma.user.findUniqueOrThrow({ where: { id: userId } }),
    ).toMatchObject({ email: "old@example.com" });
  },
);

test("an unknown account gets the name of the citizen with its Discord ID, and no user", async () => {
  await prisma.citizen.create({
    data: { handle: "Handle", discordId: DISCORD_ID },
  });
  const { context } = createTestApplicationContext();

  expect(
    await signInWithDiscord(context, { profile: PROFILE, readGuildMember }),
  ).toMatchObject({
    outcome: DiscordSignInOutcome.UnknownUser,
    newUser: { email: "new@example.com", name: "Handle" },
  });

  expect(await prisma.user.count()).toBe(0);
});

test("the record of a login links the citizen and writes the audit event", async () => {
  const userId = await createUser({ discordTwoFactorEnabled: true });
  const citizen = await prisma.citizen.create({
    data: { handle: "Handle", discordId: DISCORD_ID },
  });
  const { context, auditEvents } = createTestApplicationContext();

  await recordDiscordSignIn(context, { userId, discordUserId: DISCORD_ID });

  expect(
    await prisma.citizen.findUniqueOrThrow({ where: { id: citizen.id } }),
  ).toMatchObject({ userId });
  expect(auditEvents).toEqual([
    {
      type: AuditEventType.USER_LOGIN_V3,
      data: {
        userId,
        userEmail: "old@example.com",
        userName: null,
        discordTwoFactorEnabled: true,
      },
      createdById: userId,
    },
  ]);
});
