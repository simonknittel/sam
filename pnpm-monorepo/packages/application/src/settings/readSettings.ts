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

/** The client of the application context, or a transaction of it */
interface SettingDatabase {
  readonly prisma: Pick<ApplicationContext["prisma"], "setting">;
}

/**
 * The value of each key for the owner, or its default without a row. No
 * permission check: the caller checks it.
 */
export const readSettingValues = async (
  context: SettingDatabase,
  owner: SettingOwner,
  keys: readonly string[],
): Promise<Map<string, SettingValue>> => {
  const rows =
    keys.length > 0
      ? await context.prisma.setting.findMany({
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
  context: SettingDatabase,
  key: Key,
  owner: SettingOwner = ADMIN_SETTING_OWNER,
): Promise<SettingValueOf<Key>> => {
  const values = await readSettingValues(context, owner, [key]);

  // `parseSettingValue()` parses the value with the schema of the key
  return values.get(key) as SettingValueOf<Key>;
};

/** See `readSettingValues()`. Without an owner, an admin setting. */
export const readSettingFamilyValue = async <Family extends SettingFamily>(
  context: SettingDatabase,
  family: Family,
  member: SettingFamilyMemberTypes[Family],
  owner: SettingOwner = ADMIN_SETTING_OWNER,
): Promise<SettingFamilyValueOf<Family>> => {
  const key = getSettingFamilyKey(family, member);
  const values = await readSettingValues(context, owner, [key]);

  // `parseSettingValue()` parses the value with the schema of the family
  return values.get(key) as SettingFamilyValueOf<Family>;
};

/**
 * The rows of the members of a family that are switched off. A switch has the
 * default `true`, thus only a switched-off member has a row, with `false`.
 * Combine it with the owner columns, or use it in the relation `settings` of
 * an owner.
 */
export const getSwitchedOffSettingsWhere = (family: SettingFamily) =>
  ({
    key: { startsWith: `${family}.` },
    value: { equals: false },
  }) satisfies Prisma.SettingWhereInput;

/** The members of the rows of `getSwitchedOffSettingsWhere()` */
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
