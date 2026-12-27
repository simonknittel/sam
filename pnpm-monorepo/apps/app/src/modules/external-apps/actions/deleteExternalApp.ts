"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  deleteExternalAppInputSchema,
  deleteExternalApp as deleteExternalAppUseCase,
} from "@sam-monorepo/application";
import { EXTERNAL_APP_ERROR_TEXTS } from "../utils/externalAppErrorTexts";
import { EXTERNAL_APP_ADMINISTRATION_HREF } from "../utils/externalAppHref";

export const deleteExternalApp = createUseCaseAction({
  name: "deleteExternalApp",
  schema: deleteExternalAppInputSchema,
  useCase: deleteExternalAppUseCase,
  parseFormData: (formData) => ({
    external_app_id: formData.get("externalAppId"),
  }),
  texts: EXTERNAL_APP_ERROR_TEXTS,
  redirect: () => EXTERNAL_APP_ADMINISTRATION_HREF,
});
