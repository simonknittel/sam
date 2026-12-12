import type { PrismaClient } from "@sam-monorepo/database/client";
import {
  resolveSettingKey,
  type SettingFamily,
  type SettingKey,
} from "@sam-monorepo/domain";

/** The members of a family that a citizen or a grant switched off, sorted by their key */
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
    .then((rows) => rows.map((row) => resolveSettingKey(row.key)?.member));

/** The stored value of an admin setting, or null without a row */
export const findAdminSettingValue = (prisma: PrismaClient, key: SettingKey) =>
  prisma.setting
    .findFirst({
      where: { key, citizenId: null, oauthGrantId: null },
      select: { value: true },
    })
    .then((row) => row?.value ?? null);
