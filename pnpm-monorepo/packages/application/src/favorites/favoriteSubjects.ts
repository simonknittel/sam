import type { Favorite } from "@sam-monorepo/database/client";
import {
  APP_KEY_PATTERN,
  FavoriteSubject,
  MAXIMUM_APP_KEY_LENGTH,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../actor.js";
import { AppErrorMessage } from "../apps/appErrors.js";
import type { ApplicationContext } from "../context.js";
import { NotFoundError } from "../errors.js";
import { requireReadableEventTemplate } from "../eventTemplates/eventTemplateAccess.js";
import { idSchema } from "../pagination.js";
import { WikiPageAccessTier } from "../wiki/getAccessibleWikiPage.js";
import { requireWikiPageOfScope } from "../wiki/wikiScope.js";

type FavoriteSubjectColumn = keyof Pick<
  Favorite,
  "appKey" | "wikiPageId" | "eventTemplateId"
>;

/** What the host knows and the application package does not */
export interface FavoriteHost {
  /**
   * The keys of the apps that the actor can open (see `AppKeyNamespace`).
   * The apps are code of the host, thus only the host can resolve them. Only
   * a favorite of an app calls it.
   */
  readonly findVisibleAppKeys: () => Promise<ReadonlySet<string>>;
}

/** The fields of the subject that the audit event records */
interface VisibleFavoriteSubject {
  /** The event of a wiki page of an event, see `WikiPageAuditScope` */
  readonly eventId: string | null;
}

interface FavoriteSubjectRule {
  readonly column: FavoriteSubjectColumn;
  readonly subjectIdSchema: z.ZodType<string>;
  /**
   * @throws NotFoundError when the subject does not exist, or the actor
   * cannot see it
   */
  readonly requireVisibleSubject: (
    context: ApplicationContext,
    actor: Actor,
    subjectId: string,
    host: FavoriteHost,
  ) => Promise<VisibleFavoriteSubject>;
}

/**
 * Everything the generic favorites need to know about a subject kind. A
 * citizen can save, and also remove, only a favorite of a subject that the
 * citizen can see. The reads do not filter: a subject that became invisible
 * drops out of the lists of its app, and the favorite stays in case the
 * access returns.
 *
 * To add a subject kind:
 * 1. In the database: see the comment of the `Favorite` model.
 * 2. Add a value to the `FavoriteSubject` enum of the domain package.
 * 3. Add a rule here.
 * 4. In the app: show `<FavoriteButton>` on the subject, and get the
 *    favorites of the actor with `getFavoriteSubjectIds()` of the favorites
 *    module.
 */
export const FAVORITE_SUBJECT_RULES: Record<
  FavoriteSubject,
  FavoriteSubjectRule
> = {
  [FavoriteSubject.App]: {
    column: "appKey",
    subjectIdSchema: z
      .string()
      .max(MAXIMUM_APP_KEY_LENGTH)
      .regex(APP_KEY_PATTERN)
      .describe("The namespaced key of the app, for example integrated:tasks."),
    // A redacted app has no key, thus it is never in the set
    requireVisibleSubject: async (_context, _actor, appKey, host) => {
      if (!(await host.findVisibleAppKeys()).has(appKey))
        throw new NotFoundError(AppErrorMessage.AppNotFound);

      return { eventId: null };
    },
  },

  [FavoriteSubject.WikiPage]: {
    column: "wikiPageId",
    subjectIdSchema: idSchema,
    // Also in a briefing that is over, because a favorite is personal data
    requireVisibleSubject: async (context, actor, pageId) => {
      const { page } = await requireWikiPageOfScope(
        context,
        actor,
        pageId,
        WikiPageAccessTier.Read,
      );

      return { eventId: page.eventId };
    },
  },

  [FavoriteSubject.EventTemplate]: {
    column: "eventTemplateId",
    subjectIdSchema: idSchema,
    // The list shows the deleted templates to the actors who can restore them
    requireVisibleSubject: async (context, actor, templateId) => {
      await requireReadableEventTemplate(context, actor, templateId, {
        allowDeleted: true,
      });

      return { eventId: null };
    },
  },
};
