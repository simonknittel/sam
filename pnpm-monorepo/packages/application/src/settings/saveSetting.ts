import type { SettingValue } from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { withSpan } from "../withSpan.js";
import { resolveSettingOwner, SettingAccess } from "./resolveSettingOwner.js";
import {
  genericSettingKeySchema,
  oauthGrantIdSchema,
  resolveKnownSettingKey,
} from "./settingInput.js";
import { requireSettingReferences } from "./settingReferences.js";
import { writeSettings } from "./writeSettings.js";

/** The generic save, see `genericSettingKeySchema` */
export const saveSettingInputSchema = z
  .object({
    key: genericSettingKeySchema,
    value: z
      .unknown()
      .describe("The new value. The key gives its schema and its default."),
    oauth_grant_id: oauthGrantIdSchema,
  })
  .transform((input, context) => {
    const { definition } = resolveKnownSettingKey(input.key);
    const value = definition.schema.safeParse(input.value);
    if (!value.success) {
      context.issues.push({
        code: "custom",
        message: "The value does not fit the setting",
        path: ["value"],
        input: input.value,
      });

      return z.NEVER;
    }

    return { ...input, value: value.data };
  });

export type SaveSettingInput = z.output<typeof saveSettingInputSchema>;

export interface SaveSettingOutput {
  readonly key: string;
  readonly value: SettingValue;
  /** False when the setting already had the value */
  readonly changed: boolean;
}

/**
 * See `resolveSettingOwner()` for the checks. For a key of a family without a
 * closed list of members, the host checks first that the member exists (see
 * `genericSettingKeySchema`).
 */
export const saveSetting = (
  context: ApplicationContext,
  actor: Actor,
  input: SaveSettingInput,
): Promise<SaveSettingOutput> =>
  withSpan(context, "saveSetting", async () => {
    const resolvedKey = resolveKnownSettingKey(input.key);
    const owner = await resolveSettingOwner(
      context,
      actor,
      [resolvedKey],
      input.oauth_grant_id,
      SettingAccess.Write,
    );
    await requireSettingReferences(
      context.prisma,
      resolvedKey.definition,
      input.value,
    );

    const changes = await writeSettings(context, actor, owner, [
      { key: input.key, value: input.value },
    ]);

    return { key: input.key, value: input.value, changed: changes.length > 0 };
  });
