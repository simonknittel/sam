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
  [AccessErrorMessage.EveryoneAboveView]:
    "Für alle kannst du nur das Ansehen freigeben.",
  [AccessErrorMessage.PositionMissing]: "Wähle eine Position aus.",
  [AccessErrorMessage.DuplicateGrantee]:
    "Jeder Citizen und jede Rolle darf nur einmal vorkommen.",
  [AccessErrorMessage.TooManyRoleGrants]: "Du hast zu viele Rollen ausgewählt.",
  [AccessErrorMessage.TooManyCitizenGrants]:
    "Du hast zu viele Citizens ausgewählt.",
  [AccessErrorMessage.UnknownRole]: "Mindestens eine Rolle gibt es nicht mehr.",
  [AccessErrorMessage.UnknownCitizen]:
    "Mindestens einen ausgewählten Citizen gibt es nicht mehr.",
  [AccessErrorMessage.OwnerNotFound]: "Citizen nicht gefunden",
  [AccessErrorMessage.OwnerChanged]:
    "Der Besitzer hat sich inzwischen geändert. Lade die Seite neu.",
  [AccessErrorMessage.NoManagerSelected]:
    "Wähle mindestens einen Citizen oder eine Rolle aus.",
  [AccessErrorMessage.NotManager]: "Dieser Manager wurde bereits entfernt.",
  [AccessErrorMessage.OwnerNotRemovable]: "Der Besitzer bleibt immer Manager.",
} satisfies ApplicationErrorTexts;
