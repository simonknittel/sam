"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  createExternalAppInputSchema,
  createExternalApp as createExternalAppUseCase,
} from "@sam-monorepo/application";
import { EXTERNAL_APP_ERROR_TEXTS } from "../utils/externalAppErrorTexts";
import { getExternalAppAdministrationHref } from "../utils/externalAppHref";

/** The new app is a draft. Its page has the other settings. */
export const createExternalApp = createUseCaseAction({
  name: "createExternalApp",
  schema: createExternalAppInputSchema,
  useCase: createExternalAppUseCase,
  parseFormData: (formData) => ({ name: formData.get("name") }),
  texts: EXTERNAL_APP_ERROR_TEXTS,
  redirect: (app) => getExternalAppAdministrationHref(app.id),
});
