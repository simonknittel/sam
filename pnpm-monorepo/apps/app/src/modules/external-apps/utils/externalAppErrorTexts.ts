import {
  ACCESS_ERROR_TEXTS,
  type ApplicationErrorTexts,
} from "@/modules/application";
import { ExternalAppErrorMessage } from "@sam-monorepo/application";

export const EXTERNAL_APP_ERROR_TEXTS: ApplicationErrorTexts = {
  ...ACCESS_ERROR_TEXTS,
  [ExternalAppErrorMessage.NotFound]: "Diese App gibt es nicht mehr.",
  [ExternalAppErrorMessage.NameOrSlugTaken]:
    "Eine externe App mit diesem Namen oder dieser Adresse existiert bereits.",
  [ExternalAppErrorMessage.UrlOfSam]:
    "Eine Seite des SAM kannst du nicht einbetten.",
};
