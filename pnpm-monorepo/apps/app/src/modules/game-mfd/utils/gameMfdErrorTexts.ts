import "server-only";

import {
  ACCESS_ERROR_TEXTS,
  type ApplicationErrorTexts,
} from "@/modules/application";
import { REMOTE_CONTROL_PROGRAM_ERROR_TEXTS } from "@/modules/remote-control-program/utils/remoteControlProgramErrorTexts";
import { GameMfdErrorMessage } from "@sam-monorepo/application";
import { MAXIMUM_OWNED_DASHBOARDS } from "@sam-monorepo/domain";

/** Only the server imports this module, because it loads the `application` package */
export const GAME_MFD_ERROR_TEXTS: ApplicationErrorTexts = {
  ...ACCESS_ERROR_TEXTS,
  ...REMOTE_CONTROL_PROGRAM_ERROR_TEXTS,
  [GameMfdErrorMessage.DashboardNotFound]: "Dashboard nicht gefunden",
  [GameMfdErrorMessage.DashboardChanged]:
    "Das Dashboard wurde inzwischen geändert. Lade die Seite neu.",
  [GameMfdErrorMessage.TooManyDashboards]: `Du hast schon ${MAXIMUM_OWNED_DASHBOARDS} Dashboards. Lösche zuerst eins davon.`,
  [GameMfdErrorMessage.NewOwnerHasTooManyDashboards]: `Dieser Citizen hat schon ${MAXIMUM_OWNED_DASHBOARDS} Dashboards.`,
  [GameMfdErrorMessage.WidgetNotAllowed]:
    "Ein Widget ist ungültig. Lade die Seite neu.",
};
