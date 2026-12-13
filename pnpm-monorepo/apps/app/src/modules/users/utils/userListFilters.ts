import {
  choiceFilter,
  defineListFilters,
  sortFilter,
  textFilter,
} from "@/modules/common/utils/listFilters";
import {
  UserBanStatus,
  UserSort,
  UserTwoFactorStatus,
} from "@sam-monorepo/application";

/**
 * Only server components import this file: a client module must not import a
 * value from the package `application`.
 */
export const userListFilters = defineListFilters(
  {
    /** The sidebar names the TeamSpeak ID only with `teamspeak-id;read` */
    q: textFilter({ label: "Handle, Discord ID oder TeamSpeak ID" }),
    sort: sortFilter({
      choices: [
        { value: UserSort.CreatedAtDescending, label: "Registriert am ↓" },
        { value: UserSort.CreatedAtAscending, label: "Registriert am ↑" },
        {
          value: UserSort.EmailVerifiedDescending,
          label: "Datenschutzerklärung ↓",
        },
        {
          value: UserSort.EmailVerifiedAscending,
          label: "Datenschutzerklärung ↑",
        },
        { value: UserSort.NameAscending, label: "Handle A - Z" },
        { value: UserSort.NameDescending, label: "Handle Z - A" },
      ],
      defaultValue: UserSort.CreatedAtDescending,
    }),
    banned: choiceFilter({
      label: "Gesperrt",
      choices: [
        { value: UserBanStatus.All, label: "Alle" },
        { value: UserBanStatus.Banned, label: "Nur gesperrte" },
        { value: UserBanStatus.Active, label: "Nur aktive" },
      ],
      defaultValue: UserBanStatus.All,
    }),
    two_factor: choiceFilter({
      label: "Discord 2FA",
      choices: [
        { value: UserTwoFactorStatus.All, label: "Alle" },
        { value: UserTwoFactorStatus.Enabled, label: "Aktiv" },
        { value: UserTwoFactorStatus.Disabled, label: "Inaktiv" },
        { value: UserTwoFactorStatus.Unknown, label: "Unbekannt" },
      ],
      defaultValue: UserTwoFactorStatus.All,
    }),
  },
  { cursorPagination: true },
);
