import type {
  SettingKey,
  SettingValue,
  SettingValueOf,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { withSpan } from "../withSpan.js";
import { readSettingValues } from "./readSettings.js";
import { resolveReadableSettingOwner } from "./requireSettingOwner.js";
import {
  MAXIMUM_SETTING_KEYS,
  oauthGrantIdSchema,
  resolveKnownSettingKey,
  settingKeySchema,
} from "./settingInput.js";

export const findSettingsInputSchema = z.object({
  /** Keys of one scope */
  keys: z.array(settingKeySchema).max(MAXIMUM_SETTING_KEYS),
  oauth_grant_id: oauthGrantIdSchema,
});

export type FindSettingsInput = z.output<typeof findSettingsInputSchema>;

export interface SettingOutput {
  readonly key: string;
  readonly value: SettingValue;
}

/**
 * The values of the settings of one owner, or their defaults. A citizen reads
 * the own settings, and the owner of a grant reads its settings. An admin
 * setting needs no permission to read it: the pages and the shell show the
 * values to everyone.
 */
export const findSettings = (
  context: ApplicationContext,
  actor: Actor,
  input: FindSettingsInput,
): Promise<SettingOutput[]> =>
  withSpan(context, "findSettings", async () => {
    const resolvedKeys = input.keys.map(resolveKnownSettingKey);
    const owner = await resolveReadableSettingOwner(
      context,
      actor,
      resolvedKeys,
      input.oauth_grant_id,
    );

    // An actor without a citizen has no rows, thus the defaults apply
    const values = owner
      ? await readSettingValues(context, owner, input.keys)
      : new Map<string, SettingValue>();

    return input.keys.map((key) => ({
      key,
      value:
        values.get(key) ?? resolveKnownSettingKey(key).definition.defaultValue,
    }));
  });

export interface FindSettingInput<Key extends SettingKey> {
  readonly key: Key;
  readonly oauth_grant_id?: string | null;
}

/** The value of one setting with one key, or its default. See `findSettings()`. */
export const findSetting = async <Key extends SettingKey>(
  context: ApplicationContext,
  actor: Actor,
  input: FindSettingInput<Key>,
): Promise<SettingValueOf<Key>> => {
  const [setting] = await findSettings(context, actor, {
    keys: [input.key],
    oauth_grant_id: input.oauth_grant_id ?? null,
  });

  // `findSettings()` parses the value with the schema of the key
  return setting?.value as SettingValueOf<Key>;
};
