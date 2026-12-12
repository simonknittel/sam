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

const toIds = (value: SettingValue): string[] => {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value;

  return [];
};

/**
 * The ids of the value must name existing rows. The settings are global
 * curation, thus the permissions of the wiki pages do not apply.
 */
export const requireSettingReferences = async (
  context: Pick<ApplicationContext, "prisma">,
  definition: SettingDefinition | SettingFamilyDefinition,
  value: SettingValue,
): Promise<void> => {
  const ids = [...new Set(toIds(value))];
  if (!definition.references || ids.length === 0) return;

  let existingCount: number;
  switch (definition.references) {
    case SettingReference.Roles:
      existingCount = await context.prisma.role.count({
        where: { id: { in: ids } },
      });
      break;

    case SettingReference.LiveWikiPages:
      existingCount = await context.prisma.wikiPage.count({
        where: {
          id: { in: ids },
          namespace: WikiPageNamespace.WIKI,
          deletedAt: null,
        },
      });
      break;

    default:
      throw new Error(
        `Unknown setting reference: ${definition.references satisfies never}`,
      );
  }

  if (existingCount !== ids.length)
    throw new NotFoundError(SettingErrorMessage.UnknownReference);
};
