import { AuditEventType, FavoriteSubject } from "@sam-monorepo/domain";
import * as z from "zod";
import { requireCitizen, type Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { withSpan } from "../withSpan.js";
import {
  FAVORITE_SUBJECT_RULES,
  type FavoriteHost,
} from "./favoriteSubjects.js";

/** The longest id of a subject: the key of an app (`MAXIMUM_APP_KEY_LENGTH`) */
const MAXIMUM_SUBJECT_ID_LENGTH = 128;

export const updateFavoriteInputSchema = z
  .object({
    subject: z.enum(FavoriteSubject),
    subject_id: z.string().min(1).max(MAXIMUM_SUBJECT_ID_LENGTH),
    is_favorite: z
      .boolean()
      .describe("The new state: true saves the favorite, false removes it."),
  })
  .superRefine((input, refinementContext) => {
    const rule = FAVORITE_SUBJECT_RULES[input.subject];

    if (!rule.subjectIdSchema.safeParse(input.subject_id).success)
      refinementContext.addIssue({
        code: "custom",
        path: ["subject_id"],
        message: `Not an id of the subject ${input.subject}`,
      });
  });

export type UpdateFavoriteInput = z.output<typeof updateFavoriteInputSchema>;

export interface UpdateFavoriteOutput {
  readonly subject: FavoriteSubject;
  readonly subject_id: string;
  readonly is_favorite: boolean;
  /** False when the favorite was in the requested state already */
  readonly changed: boolean;
}

/**
 * Sets the state that the button showed as the new state, not the opposite of
 * the stored state: a different tab can have changed the state before.
 * Repeated calls change nothing.
 */
export const updateFavorite = (
  context: ApplicationContext,
  actor: Actor,
  input: UpdateFavoriteInput,
  host: FavoriteHost,
): Promise<UpdateFavoriteOutput> =>
  withSpan(context, "updateFavorite", async () => {
    const citizenId = requireCitizen(actor).id;

    const rule = FAVORITE_SUBJECT_RULES[input.subject];
    const subject = await rule.requireVisibleSubject(
      context,
      actor,
      input.subject_id,
      host,
    );

    /**
     * No change when the favorite is already in the requested state: the
     * writes do not fail, and the count tells if they changed something
     */
    const { count } = input.is_favorite
      ? await context.prisma.favorite.createMany({
          data: [{ citizenId, [rule.column]: input.subject_id }],
          skipDuplicates: true,
        })
      : await context.prisma.favorite.deleteMany({
          where: { citizenId, [rule.column]: input.subject_id },
        });

    if (count > 0)
      await context.audit.create([
        {
          type: AuditEventType.FAVORITE_UPDATED,
          data: {
            citizenId,
            subject: input.subject,
            subjectId: input.subject_id,
            isFavorite: input.is_favorite,
            eventId: subject.eventId ?? undefined,
          },
          createdById: actor.userId,
        },
      ]);

    return {
      subject: input.subject,
      subject_id: input.subject_id,
      is_favorite: input.is_favorite,
      changed: count > 0,
    };
  });
