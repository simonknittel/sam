"use server";

import { ActionRefresh, createUseCaseAction } from "@/modules/application";
import {
  updateShareGrantInputSchema,
  updateShareGrant as updateShareGrantUseCase,
} from "@sam-monorepo/application";
import { parseShareGrantFormData } from "../utils/parseShareGrantFormData";
import { SHARE_GRANT_ERROR_TEXTS } from "../utils/remoteControlProgramErrorTexts";
import { SHARE_GRANT_KIND_TEXTS } from "../utils/shareGrantKinds";

/** The client fetches the popover again after the action (see `useSharingPopoverAction()`) */
export const updateShareGrant = createUseCaseAction({
  name: "updateShareGrant",
  schema: updateShareGrantInputSchema,
  useCase: updateShareGrantUseCase,
  parseFormData: parseShareGrantFormData,
  texts: SHARE_GRANT_ERROR_TEXTS,
  refresh: ActionRefresh.Never,
  success: (_t, grant) => SHARE_GRANT_KIND_TEXTS[grant.operation].updatedText,
});
