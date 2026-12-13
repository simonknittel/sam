import {
  EventSourceType,
  EventVisibilityType,
  type Actor,
} from "@sam-monorepo/application";
import {
  EventApplicationStatus,
  EventInvitationStatus,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { citizenReferenceSchema, dateTimeOutputSchema } from "../../schemas.js";

export const eventOutputSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  start_time: dateTimeOutputSchema,
  end_time: dateTimeOutputSchema
    .nullable()
    .describe("Null when the event has no explicit end."),
  location: z.string().nullable(),
  visibility: z.enum(EventVisibilityType),
  visibility_role_ids: z
    .array(z.string())
    .describe(
      "The roles that see a restricted event. The manager roles (manager_role_ids) see it too. Empty when the user cannot manage the event.",
    ),
  source: z.enum(EventSourceType),
  lineup_enabled: z.boolean(),
  participation_enabled: z
    .boolean()
    .describe(
      "False when a manager turned off the participation: nobody can sign up, apply or be added, and the lineup is not available.",
    ),
  application_required: z
    .boolean()
    .describe(
      "True when a citizen cannot sign up without an invitation, but applies, and a manager approves or declines the application. A user with can_manage (see get_event) signs up directly.",
    ),
  created_by: citizenReferenceSchema
    .nullable()
    .describe("The creator. Gives no rights."),
  owner: citizenReferenceSchema
    .nullable()
    .describe(
      "The organizer: manages the event. Null when the event has no owner.",
    ),
  managers: z
    .array(citizenReferenceSchema)
    .describe("The citizens who manage the event, without the owner."),
  manager_role_ids: z
    .array(z.string())
    .describe("The roles whose members manage the event."),
  participants: z.array(
    z.strictObject({
      citizen: citizenReferenceSchema.nullable(),
      comment: z.string().nullable(),
      created_at: dateTimeOutputSchema,
    }),
  ),
  invitations: z
    .array(
      z.strictObject({
        citizen: citizenReferenceSchema.nullable(),
        status: z.enum(EventInvitationStatus),
        message: z
          .string()
          .nullable()
          .describe("The note of the manager to the citizen."),
        decline_comment: z
          .string()
          .nullable()
          .describe("The note of the citizen when they declined."),
        invited_by: citizenReferenceSchema.nullable(),
        created_at: dateTimeOutputSchema,
      }),
    )
    .describe(
      "The open invitations, and the declined invitations of citizens who did not sign up later. The newest first.",
    ),
  applications: z
    .array(
      z.strictObject({
        citizen: citizenReferenceSchema.nullable(),
        status: z.enum(EventApplicationStatus),
        comment: z
          .string()
          .nullable()
          .describe("The note of the citizen to the managers."),
        decline_reason: z
          .string()
          .nullable()
          .describe("The note of the manager when they declined."),
        declined_by: citizenReferenceSchema.nullable(),
        created_at: dateTimeOutputSchema,
      }),
    )
    .describe(
      "The open applications to take part, and the declined applications of citizens who were not signed up later. The newest first.",
    ),
  can_manage: z.boolean(),
  can_manage_positions: z.boolean(),
  is_updatable: z.boolean(),
  is_participating: z.boolean(),
});

/**
 * The write tools of an existing event give the event like `get_event`, thus
 * they need the same permission and a citizen. The use case checks the
 * manage rules.
 */
export const isEventWriteToolVisible = (actor: Actor) =>
  actor.authorize("event", "read") && actor.citizen !== null;
