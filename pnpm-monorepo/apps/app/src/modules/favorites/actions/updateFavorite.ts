"use server";

import { createUseCaseAction } from "@/modules/application";
import { getAppKey } from "@/modules/apps/utils/getAppKey";
import { resolveAppLinks } from "@/modules/apps/utils/resolveApps";
import {
  updateFavoriteInputSchema,
  updateFavorite as updateFavoriteUseCase,
  type Actor,
} from "@sam-monorepo/application";
import { FavoriteSubject } from "@sam-monorepo/domain";

/** A redacted app has no key, thus it is never in the set */
const findVisibleAppKeys = async (actor: Actor) =>
  new Set(
    (await resolveAppLinks(actor)).flatMap((app) => getAppKey(app) ?? []),
  );

export const updateFavorite = createUseCaseAction({
  name: "updateFavorite",
  schema: updateFavoriteInputSchema,
  useCase: (context, actor, input) =>
    updateFavoriteUseCase(context, actor, input, {
      findVisibleAppKeys: () => findVisibleAppKeys(actor),
    }),
  parseFormData: (formData) => ({
    subject: formData.get("subject"),
    subject_id: formData.get("subjectId"),
    is_favorite: formData.get("isFavorite") === "1",
  }),
  /**
   * An app favorite renders nothing again: a refresh would render the whole
   * shell below an open popover, see `AppsContextProvider`. The other
   * favorites refresh also without a change, because a different tab can
   * have set the state before.
   */
  refresh: (output) => output.subject !== FavoriteSubject.App,
  success: (_t, output) =>
    output.is_favorite ? "Als Favorit gespeichert." : "Favorit entfernt.",
});
