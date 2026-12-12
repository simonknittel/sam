import { WikiPageNamespace } from "@sam-monorepo/database/client";
import {
  SettingReference,
  type SettingDefinition,
  type SettingFamilyDefinition,
  type SettingValue,
} from "@sam-monorepo/domain";
import type { ApplicationContext } from "../context.js";
import { NotFoundError } from "../errors.js";
import { SettingErrorMessage } from "./settingErrors.js";

type ReferencingDefinition = SettingDefinition | SettingFamilyDefinition;

const toIds = (value: SettingValue): string[] => {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value;

  return [];
};

/**
 * The ids of the value that name existing rows. The settings are global
 * curation, thus the permissions of the wiki pages do not apply.
 */
const findExistingReferences = async (
  prisma: ApplicationContext["prisma"],
  reference: SettingReference,
  ids: readonly string[],
): Promise<Set<string>> => {
  let rows: { readonly id: string }[];
  switch (reference) {
    case SettingReference.Roles:
      rows = await prisma.role.findMany({
        where: { id: { in: [...ids] } },
        select: { id: true },
      });
      break;

    case SettingReference.LiveWikiPages:
      rows = await prisma.wikiPage.findMany({
        where: {
          id: { in: [...ids] },
          namespace: WikiPageNamespace.WIKI,
          deletedAt: null,
        },
        select: { id: true },
      });
      break;

    default:
      throw new Error(
        `Unknown setting reference: ${reference satisfies never}`,
      );
  }

  return new Set(rows.map((row) => row.id));
};

/** The ids of the value must name existing rows */
export const requireSettingReferences = async (
  prisma: ApplicationContext["prisma"],
  definition: ReferencingDefinition,
  value: SettingValue,
): Promise<void> => {
  const ids = [...new Set(toIds(value))];
  if (!definition.references || ids.length === 0) return;

  const existingIds = await findExistingReferences(
    prisma,
    definition.references,
    ids,
  );
  if (existingIds.size !== ids.length)
    throw new NotFoundError(SettingErrorMessage.UnknownReference);
};

/**
 * Removes the ids of rows that do not exist any more (a deleted role, a wiki
 * page in the trash), thus a form shows the value that a save accepts. A
 * single id that does not exist gives the default.
 */
export const dropMissingSettingReferences = async (
  prisma: ApplicationContext["prisma"],
  definition: ReferencingDefinition,
  value: SettingValue,
): Promise<SettingValue> => {
  const ids = toIds(value);
  if (!definition.references || ids.length === 0) return value;

  const existingIds = await findExistingReferences(
    prisma,
    definition.references,
    ids,
  );
  if (typeof value === "string")
    return existingIds.has(value) ? value : definition.defaultValue;
  if (Array.isArray(value)) return value.filter((id) => existingIds.has(id));

  return value;
};
