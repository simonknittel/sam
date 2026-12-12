import {
  MAXIMUM_SETTING_KEY_LENGTH,
  resolveSettingKey,
  type ResolvedSettingKey,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { idSchema } from "../pagination.js";

/**
 * The most keys of one read or one save. A set of switches has one key for
 * each option, for example each notification type or each MCP tool.
 */
export const MAXIMUM_SETTING_KEYS = 500;

export const settingKeySchema = z
  .string()
  .max(MAXIMUM_SETTING_KEY_LENGTH)
  .refine((key) => resolveSettingKey(key) !== null, {
    message: "Unknown setting key",
  })
  .describe(
    "The key of the setting, for example notifications.web_push.event_created",
  );

/**
 * The registry cannot check that the member of a family without a closed list
 * exists (the MCP tools). Thus only its host saves such a key, after its own
 * check, and a user cannot fill a grant with the rows of unknown tools.
 */
const isKeyOfOpenFamily = (key: string) => {
  const resolved = resolveSettingKey(key);

  return resolved?.family != null && resolved.definition.members.all === null;
};

/** For the generic saves: refuses a key of a family without a closed list */
export const genericSettingKeySchema = settingKeySchema.refine(
  (key) => !isKeyOfOpenFamily(key),
  { message: "Only the host of the setting saves it" },
);

export const oauthGrantIdSchema = idSchema
  .nullish()
  .transform((value) => value ?? null)
  .describe("Only for a setting of a connected AI client: the id of its grant");

/** The keys of `settingKeySchema` resolve */
export const resolveKnownSettingKey = (key: string): ResolvedSettingKey => {
  const resolved = resolveSettingKey(key);
  if (!resolved) throw new Error(`Unknown setting key: ${key}`);

  return resolved;
};
