import {
  AccessGranteeKind,
  AccessGrantsPerGrantee,
  findAccessGrantsProblem,
  getAccessGranteeKey,
  includesAccessLevel,
  type AccessGrant,
  type AccessItemKindConfiguration,
  type AccessLevel,
} from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { ValidationError } from "../errors.js";
import { requireVisibleRoles } from "../roles/roleVisibility.js";
import { requireActiveCitizens } from "../spynet/requireActiveCitizens.js";
import {
  AccessErrorMessage,
  getAccessGrantsProblemMessage,
} from "./accessErrors.js";

/**
 * The grants that the change adds or raises. A kept grant stays valid, also
 * for a role that the actor cannot see or a citizen who was deleted later.
 * With one grant per grantee, a lowered grant is kept too. With one grant per
 * level, only the same level is kept (see
 * `AccessGrantsPerGrantee.OnePerLevel`): for example, a visibility role that
 * the actor cannot see cannot become a manager role of an event.
 */
const getAddedGrants = (
  configuration: AccessItemKindConfiguration,
  grants: readonly AccessGrant[],
  previousGrants: readonly AccessGrant[],
) => {
  const previousLevels = new Map<string, AccessLevel[]>();
  for (const { grantee, level } of previousGrants) {
    const granteeKey = getAccessGranteeKey(grantee);
    previousLevels.set(granteeKey, [
      ...(previousLevels.get(granteeKey) ?? []),
      level,
    ]);
  }
  const isOnePerLevel =
    configuration.grantsPerGrantee === AccessGrantsPerGrantee.OnePerLevel;

  return grants.filter(
    ({ grantee, level }) =>
      !previousLevels
        .get(getAccessGranteeKey(grantee))
        ?.some((previousLevel) =>
          isOnePerLevel
            ? previousLevel === level
            : includesAccessLevel(previousLevel, level),
        ),
  );
};

/**
 * The checks of the new grants of an item: the levels, the grantee kinds and
 * the limits of the kind, and for the added grants (see `getAddedGrants()`)
 * the roles that the actor may see, like in the role pickers, and the
 * citizens that exist and are not deleted
 */
export const requireValidAccessGrants = async (
  context: Pick<ApplicationContext, "prisma">,
  actor: Pick<Actor, "authorize">,
  configuration: AccessItemKindConfiguration,
  grants: readonly AccessGrant[],
  previousGrants: readonly AccessGrant[] = [],
): Promise<void> => {
  const problem = findAccessGrantsProblem(configuration, grants);
  if (problem !== null)
    throw new ValidationError(getAccessGrantsProblemMessage(problem));

  const addedGrantees = getAddedGrants(
    configuration,
    grants,
    previousGrants,
  ).map(({ grantee }) => grantee);
  await requireVisibleRoles(
    context,
    actor,
    addedGrantees.flatMap((grantee) =>
      grantee.kind === AccessGranteeKind.Role ? [grantee.roleId] : [],
    ),
    AccessErrorMessage.UnknownRole,
  );
  await requireActiveCitizens(
    context,
    addedGrantees.flatMap((grantee) =>
      grantee.kind === AccessGranteeKind.Citizen ? [grantee.citizenId] : [],
    ),
    AccessErrorMessage.UnknownCitizen,
  );
};
