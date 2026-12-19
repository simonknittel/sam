import {
  AccessGranteeKind,
  AccessItemKind,
  AccessLevel,
  GAME_MFD_DASHBOARD_ACCESS,
  getAccessGranteeKey,
  mergeAccessGrants,
  removeOwnerGrants,
  toCitizenAccessGrants,
  toRoleAccessGrants,
  type AccessGrant,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { CurrentAccess } from "../access/accessTarget.js";
import { changeAccessGrants } from "../access/changeAccessGrants.js";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { idSchema } from "../pagination.js";
import { withSpan } from "../withSpan.js";

export enum GameMfdSharesAction {
  Add = "add",
  Remove = "remove",
}

export const updateGameMfdDashboardSharesInputSchema = z
  .object({
    dashboard_id: idSchema,
    action: z.enum(GameMfdSharesAction),
    everyone: z
      .boolean()
      .default(false)
      .describe("True: everyone who can use the Game MFD."),
    citizen_ids: z
      .array(idSchema)
      .max(GAME_MFD_DASHBOARD_ACCESS.maximumCitizenGrants)
      .default([])
      .describe("The citizens, from search_citizens_and_organizations."),
    role_ids: z
      .array(idSchema)
      .max(GAME_MFD_DASHBOARD_ACCESS.maximumRoleGrants)
      .default([])
      .describe("The roles whose members see the dashboard, from list_roles."),
  })
  .refine(
    ({ everyone, citizen_ids, role_ids }) =>
      everyone || citizen_ids.length > 0 || role_ids.length > 0,
    "Give everyone, citizen_ids or role_ids",
  );

export type UpdateGameMfdDashboardSharesInput = z.output<
  typeof updateGameMfdDashboardSharesInputSchema
>;

const toShares = ({
  everyone,
  citizen_ids,
  role_ids,
}: UpdateGameMfdDashboardSharesInput): AccessGrant[] => [
  ...(everyone
    ? [
        {
          grantee: { kind: AccessGranteeKind.Everyone } as const,
          level: AccessLevel.View,
        },
      ]
    : []),
  ...toCitizenAccessGrants(citizen_ids, AccessLevel.View),
  ...toRoleAccessGrants(role_ids, AccessLevel.View),
];

const changeShares = (
  { grants, ownerId }: CurrentAccess,
  input: UpdateGameMfdDashboardSharesInput,
): AccessGrant[] => {
  const shares = toShares(input);

  switch (input.action) {
    case GameMfdSharesAction.Add:
      return removeOwnerGrants(
        mergeAccessGrants([...grants, ...shares]),
        ownerId,
      );

    case GameMfdSharesAction.Remove: {
      const removedKeys = new Set(
        shares.map(({ grantee }) => getAccessGranteeKey(grantee)),
      );
      return grants.filter(
        ({ grantee }) => !removedKeys.has(getAccessGranteeKey(grantee)),
      );
    }

    default:
      throw new Error(`Unknown shares action: ${input.action satisfies never}`);
  }
};

/**
 * Shares the dashboard with more citizens, roles or everyone, or ends these
 * shares. The other shares stay. A share that exists (add) or that does not
 * exist (remove) changes nothing, like the owner.
 *
 * @throws ForbiddenError, NotFoundError and ValidationError the errors of
 * `changeAccessGrants()`
 */
export const updateGameMfdDashboardShares = (
  context: ApplicationContext,
  actor: Actor,
  input: UpdateGameMfdDashboardSharesInput,
): Promise<void> =>
  withSpan(context, "updateGameMfdDashboardShares", async () => {
    await changeAccessGrants(
      context,
      actor,
      { kind: AccessItemKind.GameMfdDashboard, id: input.dashboard_id },
      (current) => changeShares(current, input),
    );
  });
