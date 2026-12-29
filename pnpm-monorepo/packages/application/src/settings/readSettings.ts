import type { Prisma } from "@sam-monorepo/database/client";
import {
  getSettingFamilyKey,
  parseSettingValue,
  resolveSettingKey,
  type SettingFamily,
  type SettingFamilyMemberTypes,
  type SettingFamilyValueOf,
  type SettingKey,
  type SettingValue,
  type SettingValueOf,
} from "@sam-monorepo/domain";
import type { ApplicationContext } from "../context.js";
import {
  ADMIN_SETTING_OWNER,
  getSettingOwnerColumns,
  type SettingOwner,
} from "./settingOwner.js";

/**
 * The value of each key for the owner, or its default without a row. No
 * permission check: the caller checks it.
 */
export const readSettingValues = async (
  prisma: ApplicationContext["prisma"],
  owner: SettingOwner,
  keys: readonly string[],
): Promise<Map<string, SettingValue>> => {
  const rows =
    keys.length > 0
      ? await prisma.setting.findMany({
          where: { key: { in: [...keys] }, ...getSettingOwnerColumns(owner) },
          select: { key: true, value: true },
        })
      : [];
  const storedValuesByKey = new Map(rows.map((row) => [row.key, row.value]));

  return new Map(
    keys.map((key) => [
      key,
      parseSettingValue(key, storedValuesByKey.get(key)),
    ]),
  );
};

/** See `readSettingValues()`. Without an owner, an admin setting. */
export const readSettingValue = async <Key extends SettingKey>(
  prisma: ApplicationContext["prisma"],
  key: Key,
  owner: SettingOwner = ADMIN_SETTING_OWNER,
): Promise<SettingValueOf<Key>> => {
  const values = await readSettingValues(prisma, owner, [key]);

  // `parseSettingValue()` parses the value with the schema of the key
  return values.get(key) as SettingValueOf<Key>;
};

/** See `readSettingValues()`. Without an owner, an admin setting. */
export const readSettingFamilyValue = async <Family extends SettingFamily>(
  prisma: ApplicationContext["prisma"],
  family: Family,
  member: SettingFamilyMemberTypes[Family],
  owner: SettingOwner = ADMIN_SETTING_OWNER,
): Promise<SettingFamilyValueOf<Family>> => {
  const key = getSettingFamilyKey(family, member);
  const values = await readSettingValues(prisma, owner, [key]);

  // `parseSettingValue()` parses the value with the schema of the family
  return values.get(key) as SettingFamilyValueOf<Family>;
};

/**
 * The rows of the switched-off members of the families (see `defaultValue` of the
 * registry), for the relation `settings` of an owner. `toSwitchedOffMembers()`
 * gives their members.
 */
export const selectSwitchedOffSettings = (
  ...families: [SettingFamily, ...SettingFamily[]]
) =>
  ({
    where: {
      OR: families.map((family) => ({ key: { startsWith: `${family}.` } })),
      value: { equals: false },
    },
    select: { key: true },
    orderBy: { key: "asc" },
  }) satisfies Prisma.SettingFindManyArgs;

/** The members of the rows of `selectSwitchedOffSettings()` */
export const toSwitchedOffMembers = <Family extends SettingFamily>(
  family: Family,
  rows: readonly { readonly key: string }[],
): SettingFamilyMemberTypes[Family][] =>
  rows.flatMap((row) => {
    const resolved = resolveSettingKey(row.key);
    // A member that the registry does not know any more stays out
    if (resolved?.family !== family) return [];

    return [resolved.member as SettingFamilyMemberTypes[Family]];
  });
