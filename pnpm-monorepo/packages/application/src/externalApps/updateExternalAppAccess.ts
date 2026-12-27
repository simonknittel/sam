import {
  AccessGranteeKind,
  AccessItemKind,
  AccessLevel,
  EXTERNAL_APP_ACCESS,
  getAccessGranteeKey,
  mergeAccessGrants,
  toCitizenAccessGrants,
  toViewAccessGrants,
  type AccessGrant,
} from "@sam-monorepo/domain";
import * as z from "zod";
import {
  changeAccessGrants,
  type AccessGrantsChangeBuilder,
} from "../access/changeAccessGrants.js";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { idSchema } from "../pagination.js";
import { isRoleVisible } from "../roles/roleVisibility.js";
import { withSpan } from "../withSpan.js";
import { requireEditableExternalApp } from "./externalAppAccess.js";
import {
  toExternalAppOutput,
  type ExternalAppOutput,
} from "./externalAppOutput.js";

export enum ExternalAppAccessAction {
  Add = "add",
  Remove = "remove",
}

const externalAppIdSchema = idSchema.describe(
  "The app from list_external_apps.",
);

const roleIdsSchema = z
  .array(idSchema)
  .max(EXTERNAL_APP_ACCESS.maximumRoleGrants);

const citizenIdsSchema = z
  .array(idSchema)
  .max(EXTERNAL_APP_ACCESS.maximumCitizenGrants);

export const updateExternalAppAccessInputSchema = z
  .object({
    external_app_id: externalAppIdSchema,
    action: z.enum(ExternalAppAccessAction),
    everyone: z
      .boolean()
      .default(false)
      .describe("True: everyone who can use SAM can open the app."),
    role_ids: roleIdsSchema
      .default([])
      .describe("The roles whose members can open the app, from list_roles."),
    team_citizen_ids: citizenIdsSchema
      .default([])
      .describe(
        "The citizens in the team of the app (Verantwortliche), from search_citizens_and_organizations. They can change the description and the image of the app.",
      ),
  })
  .refine(
    ({ everyone, role_ids, team_citizen_ids }) =>
      everyone || role_ids.length > 0 || team_citizen_ids.length > 0,
    "Give everyone, role_ids or team_citizen_ids",
  );

export type UpdateExternalAppAccessInput = z.output<
  typeof updateExternalAppAccessInputSchema
>;

export const updateExternalAppVisibilityInputSchema = z.object({
  external_app_id: externalAppIdSchema,
  everyone: z.boolean(),
  /** Ignored for everyone */
  role_ids: roleIdsSchema,
});

export type UpdateExternalAppVisibilityInput = z.output<
  typeof updateExternalAppVisibilityInputSchema
>;

export const updateExternalAppTeamInputSchema = z.object({
  external_app_id: externalAppIdSchema,
  citizen_ids: citizenIdsSchema,
});

export type UpdateExternalAppTeamInput = z.output<
  typeof updateExternalAppTeamInputSchema
>;

const isTeamGrant = ({ grantee }: AccessGrant) =>
  grantee.kind === AccessGranteeKind.Citizen;

const changeGrants = (
  context: ApplicationContext,
  actor: Actor,
  externalAppId: string,
  buildGrants: AccessGrantsChangeBuilder,
) =>
  changeAccessGrants(
    context,
    actor,
    { kind: AccessItemKind.ExternalApp, id: externalAppId },
    buildGrants,
  );

/**
 * Adds or removes a part of the access. The other grants stay. A grant that
 * exists (add) or that does not exist (remove) changes nothing.
 *
 * @throws ForbiddenError, NotFoundError and ValidationError the errors of
 * `changeAccessGrants()`
 */
export const updateExternalAppAccess = (
  context: ApplicationContext,
  actor: Actor,
  input: UpdateExternalAppAccessInput,
): Promise<ExternalAppOutput> =>
  withSpan(context, "updateExternalAppAccess", async () => {
    await changeGrants(context, actor, input.external_app_id, ({ grants }) => {
      const inputGrants = [
        ...toViewAccessGrants({
          isEveryone: input.everyone,
          roleIds: input.role_ids,
          citizenIds: [],
        }),
        ...toCitizenAccessGrants(input.team_citizen_ids, AccessLevel.Edit),
      ];

      switch (input.action) {
        case ExternalAppAccessAction.Add:
          return mergeAccessGrants([...grants, ...inputGrants]);

        case ExternalAppAccessAction.Remove: {
          const removedKeys = new Set(
            inputGrants.map(({ grantee }) => getAccessGranteeKey(grantee)),
          );
          return grants.filter(
            ({ grantee }) => !removedKeys.has(getAccessGranteeKey(grantee)),
          );
        }

        default:
          throw new Error(`Unknown action: ${input.action satisfies never}`);
      }
    });

    const { app } = await requireEditableExternalApp(
      context,
      actor,
      input.external_app_id,
    );
    return toExternalAppOutput(context, actor, app);
  });

/**
 * Replaces who can open the app. The team stays, and also the roles that the
 * actor cannot see: the form does not show them.
 *
 * @throws ForbiddenError, NotFoundError and ValidationError the errors of
 * `changeAccessGrants()`
 */
export const updateExternalAppVisibility = (
  context: ApplicationContext,
  actor: Actor,
  input: UpdateExternalAppVisibilityInput,
): Promise<void> =>
  withSpan(context, "updateExternalAppVisibility", () =>
    changeGrants(context, actor, input.external_app_id, ({ grants }) =>
      mergeAccessGrants([
        ...grants.filter(
          (grant) =>
            isTeamGrant(grant) ||
            (grant.grantee.kind === AccessGranteeKind.Role &&
              !isRoleVisible(actor, grant.grantee.roleId)),
        ),
        ...toViewAccessGrants({
          isEveryone: input.everyone,
          roleIds: input.everyone ? [] : input.role_ids,
          citizenIds: [],
        }),
      ]),
    ),
  );

/**
 * Replaces the team of the app
 *
 * @throws ForbiddenError, NotFoundError and ValidationError the errors of
 * `changeAccessGrants()`
 */
export const updateExternalAppTeam = (
  context: ApplicationContext,
  actor: Actor,
  input: UpdateExternalAppTeamInput,
): Promise<void> =>
  withSpan(context, "updateExternalAppTeam", () =>
    changeGrants(context, actor, input.external_app_id, ({ grants }) => [
      ...grants.filter((grant) => !isTeamGrant(grant)),
      ...toCitizenAccessGrants(input.citizen_ids, AccessLevel.Edit),
    ]),
  );
