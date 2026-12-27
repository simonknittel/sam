"use server";

import { createUseCaseAction } from "@/modules/application";
import { getAppKey } from "@/modules/apps/utils/getAppKey";
import { resolveAppLinks } from "@/modules/apps/utils/resolveApps";
import { AppKind } from "@/modules/apps/utils/types";
import {
  findPublishedExternalApps,
  updateFavoriteInputSchema,
  updateFavorite as updateFavoriteUseCase,
  type Actor,
  type ApplicationContext,
} from "@sam-monorepo/application";
import { FavoriteSubject } from "@sam-monorepo/domain";

const findVisibleAppKeys = async (
  context: ApplicationContext,
  actor: Actor,
) => {
  const apps = await resolveAppLinks(
    actor,
    await findPublishedExternalApps(context, actor),
  );

  return new Set(
    apps.flatMap((app) =>
      app.kind === AppKind.Redacted ? [] : getAppKey(app),
    ),
  );
};

export const updateFavorite = createUseCaseAction({
  name: "updateFavorite",
  schema: updateFavoriteInputSchema,
  useCase: (context, actor, input) =>
    updateFavoriteUseCase(context, actor, input, {
      findVisibleAppKeys: () => findVisibleAppKeys(context, actor),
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
