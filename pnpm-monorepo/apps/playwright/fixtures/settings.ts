import type { PrismaClient } from "@sam-monorepo/database/client";
import type { SettingFamily, SettingKey } from "@sam-monorepo/domain";

/**
 * The members of a family that a citizen or a grant switched off, sorted by
 * their key. A switched-off member has a row with the value false.
 */
export const findSwitchedOffMembers = (
  prisma: PrismaClient,
  family: SettingFamily,
  owner: { readonly citizenId: string } | { readonly oauthGrantId: string },
) =>
  prisma.setting
    .findMany({
      where: {
        ...owner,
        key: { startsWith: `${family}.` },
        value: { equals: false },
      },
      select: { key: true },
      orderBy: { key: "asc" },
    })
    .then((rows) => rows.map((row) => row.key.slice(family.length + 1)));

/** The stored value of an admin setting, or null without a row */
export const findAdminSettingValue = (prisma: PrismaClient, key: SettingKey) =>
  prisma.setting
    .findFirst({
      where: { key, citizenId: null, oauthGrantId: null },
      select: { value: true },
    })
    .then((row) => row?.value ?? null);
