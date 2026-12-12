"use server";

import { createUseCaseAction } from "@/modules/application";
import {
  updateEventWikiPagePermissionsInputSchema,
  updateEventWikiPagePermissions as updateEventWikiPagePermissionsUseCase,
} from "@sam-monorepo/application";
import { WIKI_ERROR_TEXTS } from "../utils/wikiErrorTexts";

export const updateEventWikiPagePermissions = createUseCaseAction({
  name: "updateEventWikiPagePermissions",
  schema: updateEventWikiPagePermissionsInputSchema,
  useCase: updateEventWikiPagePermissionsUseCase,
  parseFormData: (formData) => ({
    page_id: formData.get("id"),
    view_audience: formData.get("viewAudience"),
    /** The select sends an empty value when no position is selected */
    view_position_id: formData.get("viewPositionId") || null,
    edit_audience: formData.get("editAudience"),
    image_uploadability: formData.get("imageUploadability"),
    attachment_uploadability: formData.get("attachmentUploadability"),
  }),
  texts: WIKI_ERROR_TEXTS,
  success: (t) => t("Common.successfullySaved"),
});
