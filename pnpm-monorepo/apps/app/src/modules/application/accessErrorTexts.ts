import { AccessErrorMessage } from "@sam-monorepo/application";
import type { ApplicationErrorTexts } from "./mapApplicationErrorToActionResponse";

/**
 * The texts of the shared use cases of the access (grants and owner). The
 * texts of each item kind spread this record.
 */
export const ACCESS_ERROR_TEXTS = {
  [AccessErrorMessage.LevelNotAllowed]: "Diese Stufe ist hier nicht möglich.",
  [AccessErrorMessage.GranteeKindNotAllowed]:
    "Diese Freigabe ist hier nicht möglich.",
  [AccessErrorMessage.PositionMissing]: "Wähle eine Position aus.",
  [AccessErrorMessage.DuplicateGrantee]:
    "Jede Person und jede Rolle darf nur einmal vorkommen.",
  [AccessErrorMessage.TooManyRoleGrants]: "Du hast zu viele Rollen ausgewählt.",
  [AccessErrorMessage.TooManyCitizenGrants]:
    "Du hast zu viele Personen ausgewählt.",
  [AccessErrorMessage.UnknownRole]: "Mindestens eine Rolle gibt es nicht mehr.",
  [AccessErrorMessage.UnknownCitizen]:
    "Mindestens eine ausgewählte Person gibt es nicht mehr.",
  [AccessErrorMessage.UnknownPosition]:
    "Mindestens eine Position gibt es nicht mehr.",
  [AccessErrorMessage.OwnerNotFound]: "Citizen nicht gefunden",
} satisfies ApplicationErrorTexts;
