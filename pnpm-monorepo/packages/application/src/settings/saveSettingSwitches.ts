import { resolveSettingKey } from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { withSpan } from "../withSpan.js";
import { resolveSettingOwner, SettingAccess } from "./resolveSettingOwner.js";
import {
  genericSettingKeySchema,
  MAXIMUM_SETTING_KEYS,
  oauthGrantIdSchema,
  resolveKnownSettingKey,
} from "./settingInput.js";
import { writeSettings } from "./writeSettings.js";

export const saveSettingSwitchesInputSchema = z.object({
  /**
   * The switches of a form, each key one time. A key that is not in the list
   * keeps its value.
   */
  switches: z
    .array(
      z.object({
        key: genericSettingKeySchema.refine(
          (key) =>
            resolveSettingKey(key)?.definition.schema.safeParse(true)
              .success === true,
          { message: "The setting is not a switch" },
        ),
        enabled: z.boolean(),
      }),
    )
    .max(MAXIMUM_SETTING_KEYS)
    .refine(
      (switches) =>
        new Set(switches.map((settingSwitch) => settingSwitch.key)).size ===
        switches.length,
      { message: "A key is in the list more than one time" },
    ),
  oauth_grant_id: oauthGrantIdSchema,
});

export type SaveSettingSwitchesInput = z.output<
  typeof saveSettingSwitchesInputSchema
>;

export interface SaveSettingSwitchesOutput {
  /** The keys whose value changed */
  readonly changed_keys: string[];
}

/**
 * Saves the on/off switches of one owner in one transaction. See
 * `resolveSettingOwner()` for the checks.
 */
export const saveSettingSwitches = (
  context: ApplicationContext,
  actor: Actor,
  input: SaveSettingSwitchesInput,
): Promise<SaveSettingSwitchesOutput> =>
  withSpan(context, "saveSettingSwitches", async () => {
    const owner = await resolveSettingOwner(
      context,
      actor,
      input.switches.map((settingSwitch) =>
        resolveKnownSettingKey(settingSwitch.key),
      ),
      input.oauth_grant_id,
      SettingAccess.Write,
    );

    const changes = await writeSettings(
      context,
      actor,
      owner,
      input.switches.map((settingSwitch) => ({
        key: settingSwitch.key,
        value: settingSwitch.enabled,
      })),
    );

    return { changed_keys: changes.map((change) => change.key) };
  });
