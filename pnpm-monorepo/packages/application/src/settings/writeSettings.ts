import { createId } from "@paralleldrive/cuid2";
import {
  AuditEventType,
  isSameSettingValue,
  SettingScope,
  type SettingValue,
} from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { readSettingValues } from "./readSettings.js";
import { resolveKnownSettingKey } from "./settingInput.js";
import { getSettingOwnerColumns, type SettingOwner } from "./settingOwner.js";

export interface SettingWrite {
  readonly key: string;
  /** Parsed with the schema of the key */
  readonly value: SettingValue;
}

export interface SettingChange {
  readonly key: string;
  readonly oldValue: SettingValue;
  readonly newValue: SettingValue;
}

/**
 * Writes the values for one owner and the audit event of each change (see
 * `defaultValue` of the registry for the rows). The caller checks the owner,
 * the permissions and the references.
 *
 * The write itself tells whether it changed a row, thus two overlapping saves
 * of the same value write one audit event only. The transaction keeps all
 * writes or none.
 */
export const writeSettings = async (
  context: ApplicationContext,
  actor: Actor,
  owner: SettingOwner,
  writes: readonly SettingWrite[],
): Promise<SettingChange[]> => {
  if (writes.length === 0) return [];

  const ownerColumns = getSettingOwnerColumns(owner);
  const updatedById = actor.citizen?.id ?? null;
  const now = context.now();

  const oldValues = await readSettingValues(
    context.prisma,
    owner,
    writes.map((write) => write.key),
  );

  const changes = await context.prisma.$transaction(async (transaction) => {
    const changes: SettingChange[] = [];
    for (const write of writes) {
      const oldValue = oldValues.get(write.key) ?? null;
      if (isSameSettingValue(oldValue, write.value)) continue;

      const { definition } = resolveKnownSettingKey(write.key);
      let changed: boolean;
      if (isSameSettingValue(write.value, definition.defaultValue)) {
        const { count } = await transaction.setting.deleteMany({
          where: { key: write.key, ...ownerColumns },
        });
        changed = count > 0;
      } else {
        // The unique index has NULLS NOT DISTINCT, thus the conflict also
        // catches the row of an admin setting
        const rows = await transaction.$queryRaw<{ id: string }[]>`
          INSERT INTO "Setting" ("id", "key", "value", "citizenId", "oauthGrantId", "createdAt", "updatedAt", "updatedById")
          VALUES (${createId()}, ${write.key}, ${JSON.stringify(write.value)}::jsonb, ${ownerColumns.citizenId}, ${ownerColumns.oauthGrantId}, ${now}, ${now}, ${updatedById})
          ON CONFLICT ("key", "citizenId", "oauthGrantId") DO UPDATE
          SET "value" = EXCLUDED."value", "updatedAt" = EXCLUDED."updatedAt", "updatedById" = EXCLUDED."updatedById"
          WHERE "Setting"."value" IS DISTINCT FROM EXCLUDED."value"
          RETURNING "id"
        `;
        changed = rows.length > 0;
      }

      if (changed)
        changes.push({ key: write.key, oldValue, newValue: write.value });
    }

    return changes;
  });

  if (changes.length > 0)
    await context.audit.create(
      changes.map((change) => ({
        type: AuditEventType.SETTING_UPDATED,
        data: {
          key: change.key,
          scope: owner.scope,
          ...ownerColumns,
          oauthClientId:
            owner.scope === SettingScope.OAuthGrant
              ? owner.oauthClientId
              : null,
          oldValue: change.oldValue,
          newValue: change.newValue,
        },
        createdById: actor.userId,
      })),
    );

  return changes;
};
