import {
  AccessGranteeKind,
  AccessItemKind,
  AccessLevel,
  BRIEFING_PAGE_ACCESS,
  EVENT_ACCESS,
  EVENT_TEMPLATE_ACCESS,
  LINEUP_MAX_POSITIONS,
  TASK_ACCESS,
  WIKI_PAGE_ACCESS,
  type AccessGrant,
  type AccessGrantee,
  type AccessItemKindConfiguration,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { idSchema } from "../pagination.js";

const levelSchema = z
  .enum(AccessLevel)
  .describe(
    "View, edit or manage (settings, access, delete). A higher level includes the lower ones.",
  );

export const accessGrantInputSchema = z.discriminatedUnion("grantee_kind", [
  z.object({
    grantee_kind: z.literal(AccessGranteeKind.Citizen),
    citizen_id: idSchema,
    level: levelSchema,
  }),
  z.object({
    grantee_kind: z.literal(AccessGranteeKind.Role),
    role_id: idSchema,
    level: levelSchema,
  }),
  z.object({
    grantee_kind: z.literal(AccessGranteeKind.Everyone),
    level: levelSchema,
  }),
  z.object({
    grantee_kind: z.literal(AccessGranteeKind.EventViewers),
    level: levelSchema,
  }),
  z.object({
    grantee_kind: z.literal(AccessGranteeKind.EventParticipants),
    level: levelSchema,
  }),
  z.object({
    grantee_kind: z.literal(AccessGranteeKind.EventManagers),
    level: levelSchema,
  }),
  z.object({
    grantee_kind: z.literal(AccessGranteeKind.Position),
    position_id: idSchema,
    level: levelSchema,
  }),
]);

export type AccessGrantInput = z.infer<typeof accessGrantInputSchema>;

/**
 * The limit of the request: the limits of the role and citizen grants of the
 * kind, one grant for each group, and one grant for each position of a
 * lineup. `findAccessGrantsProblem()` checks the exact limits.
 */
const getMaximumAccessGrantCount = (
  configuration: AccessItemKindConfiguration,
) =>
  configuration.allowedGranteeKinds.reduce((count, kind) => {
    switch (kind) {
      case AccessGranteeKind.Citizen:
        return count + configuration.maximumCitizenGrants;
      case AccessGranteeKind.Role:
        return count + configuration.maximumRoleGrants;
      case AccessGranteeKind.Position:
        return count + LINEUP_MAX_POSITIONS;
      case AccessGranteeKind.Everyone:
      case AccessGranteeKind.EventViewers:
      case AccessGranteeKind.EventParticipants:
      case AccessGranteeKind.EventManagers:
        return count + 1;
      default:
        throw new Error(`Unknown grantee kind: ${kind satisfies never}`);
    }
  }, 0);

const toItemGrantsSchema = (configuration: AccessItemKindConfiguration) =>
  z
    .array(accessGrantInputSchema)
    .max(getMaximumAccessGrantCount(configuration))
    .describe(
      "All grants of the item after the change. The list replaces the grants of the item. Each grantee has at most one grant.",
    );

export const accessItemGrantsInputSchema = z.discriminatedUnion("item_kind", [
  z.object({
    item_kind: z.literal(AccessItemKind.EventTemplate),
    item_id: idSchema,
    grants: toItemGrantsSchema(EVENT_TEMPLATE_ACCESS),
  }),
  z.object({
    item_kind: z.literal(AccessItemKind.WikiPage),
    item_id: idSchema,
    grants: toItemGrantsSchema(WIKI_PAGE_ACCESS),
  }),
  z.object({
    item_kind: z.literal(AccessItemKind.BriefingPage),
    item_id: idSchema,
    grants: toItemGrantsSchema(BRIEFING_PAGE_ACCESS),
  }),
  z.object({
    item_kind: z.literal(AccessItemKind.Event),
    item_id: idSchema,
    grants: toItemGrantsSchema(EVENT_ACCESS),
  }),
  z.object({
    item_kind: z.literal(AccessItemKind.Task),
    item_id: idSchema,
    grants: toItemGrantsSchema(TASK_ACCESS),
  }),
]);

const toAccessGranteeOfInput = (input: AccessGrantInput): AccessGrantee => {
  switch (input.grantee_kind) {
    case AccessGranteeKind.Citizen:
      return { kind: input.grantee_kind, citizenId: input.citizen_id };
    case AccessGranteeKind.Role:
      return { kind: input.grantee_kind, roleId: input.role_id };
    case AccessGranteeKind.Position:
      return { kind: input.grantee_kind, positionId: input.position_id };
    case AccessGranteeKind.Everyone:
    case AccessGranteeKind.EventViewers:
    case AccessGranteeKind.EventParticipants:
    case AccessGranteeKind.EventManagers:
      return { kind: input.grantee_kind };
    default:
      throw new Error(
        `Unknown grantee: ${JSON.stringify(input satisfies never)}`,
      );
  }
};

export const toAccessGrantOfInput = (input: AccessGrantInput): AccessGrant => ({
  grantee: toAccessGranteeOfInput(input),
  level: input.level,
});

export interface AccessGrantOutput {
  readonly grantee_kind: AccessGranteeKind;
  /** Only for the grantee kind "citizen" */
  readonly citizen_id: string | null;
  /** Only for the grantee kind "role" */
  readonly role_id: string | null;
  /**
   * Only for the grantee kind "position". Null also for a grant of a deleted
   * position, which names nobody.
   */
  readonly position_id: string | null;
  readonly level: AccessLevel;
}

export const toAccessGrantOutput = ({
  grantee,
  level,
}: AccessGrant): AccessGrantOutput => ({
  grantee_kind: grantee.kind,
  citizen_id:
    grantee.kind === AccessGranteeKind.Citizen ? grantee.citizenId : null,
  role_id: grantee.kind === AccessGranteeKind.Role ? grantee.roleId : null,
  position_id:
    grantee.kind === AccessGranteeKind.Position ? grantee.positionId : null,
  level,
});
