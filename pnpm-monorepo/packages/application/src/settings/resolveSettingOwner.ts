import { SettingScope, type ResolvedSettingKey } from "@sam-monorepo/domain";
import { requireCitizen, requirePermission, type Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { NotFoundError, ValidationError } from "../errors.js";
import { getOwnMcpGrantWhere } from "../mcpSettings/ownMcpGrant.js";
import { SettingErrorMessage } from "./settingErrors.js";
import { ADMIN_SETTING_OWNER, type SettingOwner } from "./settingOwner.js";

export enum SettingAccess {
  Read = "read",
  Write = "write",
}

const requireOneScope = (
  resolvedKeys: readonly ResolvedSettingKey[],
): SettingScope | null => {
  const scopes = new Set(
    resolvedKeys.map((resolved) => resolved.definition.scope),
  );
  if (scopes.size > 1)
    throw new ValidationError(SettingErrorMessage.KeysOfDifferentScopes);

  return [...scopes][0] ?? null;
};

const requireOwnGrant = async (
  context: ApplicationContext,
  actor: Actor,
  oauthGrantId: string | null,
): Promise<SettingOwner> => {
  if (!oauthGrantId)
    throw new ValidationError(SettingErrorMessage.GrantMissing);

  const grant = await context.prisma.oAuthGrant.findFirst({
    where: { id: oauthGrantId, ...getOwnMcpGrantWhere(context, actor) },
    select: { id: true, clientId: true },
  });
  if (!grant) throw new NotFoundError(SettingErrorMessage.GrantNotFound);

  return {
    scope: SettingScope.OAuthGrant,
    oauthGrantId: grant.id,
    oauthClientId: grant.clientId,
  };
};

/**
 * The owner of the settings of the keys. All keys must belong to one scope. A
 * citizen has only the own settings, and a setting of a connected AI client
 * needs the owner of the grant. A write needs the permission of each key (an
 * admin setting always has one); a read of an admin setting needs no
 * permission, because the pages and the shell show the values to everyone.
 *
 * @returns null for a read of personal settings by an actor without a citizen:
 * such an actor has no rows, thus the defaults apply
 */
export async function resolveSettingOwner(
  context: ApplicationContext,
  actor: Actor,
  resolvedKeys: readonly ResolvedSettingKey[],
  oauthGrantId: string | null,
  access: SettingAccess.Write,
): Promise<SettingOwner>;
export async function resolveSettingOwner(
  context: ApplicationContext,
  actor: Actor,
  resolvedKeys: readonly ResolvedSettingKey[],
  oauthGrantId: string | null,
  access: SettingAccess.Read,
): Promise<SettingOwner | null>;
export async function resolveSettingOwner(
  context: ApplicationContext,
  actor: Actor,
  resolvedKeys: readonly ResolvedSettingKey[],
  oauthGrantId: string | null,
  access: SettingAccess,
): Promise<SettingOwner | null> {
  if (access === SettingAccess.Write)
    for (const { definition } of resolvedKeys)
      if (definition.permission)
        requirePermission(
          actor,
          definition.permission.resource,
          definition.permission.operation,
        );

  const scope = requireOneScope(resolvedKeys);
  if (scope !== SettingScope.OAuthGrant && oauthGrantId)
    throw new ValidationError(SettingErrorMessage.GrantOfWrongScope);

  switch (scope) {
    case null:
    case SettingScope.Admin:
      return ADMIN_SETTING_OWNER;

    case SettingScope.Citizen:
      if (!actor.citizen && access === SettingAccess.Read) return null;

      return {
        scope: SettingScope.Citizen,
        citizenId: requireCitizen(actor).id,
      };

    case SettingScope.OAuthGrant:
      return requireOwnGrant(context, actor, oauthGrantId);

    default:
      throw new Error(`Unknown setting scope: ${scope satisfies never}`);
  }
}
