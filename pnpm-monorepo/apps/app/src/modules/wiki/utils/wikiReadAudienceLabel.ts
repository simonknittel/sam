import {
  BriefingAudienceKind,
  type BriefingAudience,
} from "@sam-monorepo/domain";

/**
 * Roles that read only because they hold `wiki;manage` do not count, see
 * `resolveWikiPageReadAudience()`
 */
export interface WikiRoleReadAudience {
  readonly isEverybody: boolean;
  readonly hasReadRoles: boolean;
}

/** The widest audience, worded the same in both wiki models */
const EVERYBODY_LABEL = "alle";

/**
 * The roles are neither named nor counted: their names must not reach a viewer
 * who may not browse them, and a number would mislead more than it says — role
 * inheritance and the higher tiers put roles into the audience that the page
 * itself never mentions. The dialog stays the exact view.
 */
export const getWikiRoleReadAudienceLabel = ({
  isEverybody,
  hasReadRoles,
}: WikiRoleReadAudience): string => {
  if (isEverybody) return EVERYBODY_LABEL;
  return hasReadRoles ? "ausgewählte Rollen" : "nur Besitzer & Manager";
};

/**
 * Takes the page's effective viewing audience, so
 * `getEffectiveBriefingAudience()` resolves the inheritance first
 */
export const getEventWikiReadAudienceLabel = (
  { kind, positionId }: BriefingAudience,
  positionNameOf: (positionId: string) => string | undefined,
): string => {
  switch (kind) {
    case BriefingAudienceKind.All:
      return EVERYBODY_LABEL;

    case BriefingAudienceKind.Participants:
      return "Eventteilnehmer";

    case BriefingAudienceKind.Position: {
      const name = positionId ? positionNameOf(positionId) : undefined;
      /** A deleted group leaves the label nameless instead of empty */
      return name ? `Aufstellung „${name}“` : "Aufstellung";
    }

    case BriefingAudienceKind.Managers:
    /** Nothing to inherit from — most restrictive, like in the resolver */
    case BriefingAudienceKind.Inherit:
      return "Event-Manager";

    default:
      throw new Error(`Unexpected audience: ${kind satisfies never}`);
  }
};
