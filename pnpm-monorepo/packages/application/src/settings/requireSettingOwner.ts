import { SettingScope, type ResolvedSettingKey } from "@sam-monorepo/domain";
import { requireCitizen, requirePermission, type Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { NotFoundError, ValidationError } from "../errors.js";
import { getOwnMcpGrantWhere } from "../mcpSettings/ownMcpGrant.js";
import { SettingErrorMessage } from "./settingErrors.js";
import { ADMIN_SETTING_OWNER, type SettingOwner } from "./settingOwner.js";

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
    select: { id: true },
  });
  if (!grant) throw new NotFoundError(SettingErrorMessage.GrantNotFound);

  return { scope: SettingScope.OAuthGrant, oauthGrantId: grant.id };
};

/**
 * The owner of the settings that the actor reads. All keys must belong to one
 * scope. An admin setting needs no permission to read it, and an actor
 * without a citizen reads the defaults of the personal settings.
 *
 * @returns null for an actor without a citizen and personal settings
 */
export const resolveReadableSettingOwner = async (
  context: ApplicationContext,
  actor: Actor,
  resolvedKeys: readonly ResolvedSettingKey[],
  oauthGrantId: string | null,
): Promise<SettingOwner | null> => {
  const scope = requireOneScope(resolvedKeys);
  if (scope !== SettingScope.OAuthGrant && oauthGrantId)
    throw new ValidationError(SettingErrorMessage.GrantOfWrongScope);

  switch (scope) {
    case null:
    case SettingScope.Admin:
      return ADMIN_SETTING_OWNER;

    case SettingScope.Citizen:
      return actor.citizen
        ? { scope: SettingScope.Citizen, citizenId: actor.citizen.id }
        : null;

    case SettingScope.OAuthGrant:
      return requireOwnGrant(context, actor, oauthGrantId);

    default:
      throw new Error(`Unknown setting scope: ${scope satisfies never}`);
  }
};

/**
 * The owner of the settings that the actor changes: a citizen changes only
 * the own settings, a setting of a connected AI client needs the owner of the
 * grant, and each key needs its permission (an admin setting always has one).
 * All keys must belong to one scope.
 */
export const requireWritableSettingOwner = async (
  context: ApplicationContext,
  actor: Actor,
  resolvedKeys: readonly ResolvedSettingKey[],
  oauthGrantId: string | null,
): Promise<SettingOwner> => {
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
      return {
        scope: SettingScope.Citizen,
        citizenId: requireCitizen(actor).id,
      };

    case SettingScope.OAuthGrant:
      return requireOwnGrant(context, actor, oauthGrantId);

    default:
      throw new Error(`Unknown setting scope: ${scope satisfies never}`);
  }
};
