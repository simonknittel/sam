import { GrantOperation } from "@sam-monorepo/domain";

/**
 * The texts of the kinds of grants (see "Remote access layer" of
 * `docs/architecture/remote-control-program/README.md`)
 */
interface ShareGrantKindTexts {
  /** The heading of the list of the grants */
  readonly listHeading: string;
  readonly emptyListText: string;
  /** The button that shows the form, and the name of the form */
  readonly newGrantLabel: string;
  readonly granteeQuestion: string;
  /** The success text of the action `createShareGrant` */
  readonly createdText: string;
}

export const SHARE_GRANT_KIND_TEXTS: Readonly<
  Record<GrantOperation, ShareGrantKindTexts>
> = {
  [GrantOperation.Read]: {
    listHeading: "Live-Freigaben",
    emptyListText: "Du hast gerade keine aktiven Live-Freigaben.",
    newGrantLabel: "Neue Live-Freigabe",
    granteeQuestion: "Mit wem möchtest du deine Live-Daten teilen?",
    createdText: "Live-Freigabe erstellt",
  },
  [GrantOperation.ReadHistory]: {
    listHeading: "Verlaufsfreigaben",
    emptyListText: "Du hast gerade keine Verlaufsfreigaben.",
    newGrantLabel: "Neue Verlaufsfreigabe",
    granteeQuestion: "Mit wem möchtest du deine älteren Daten teilen?",
    createdText: "Verlaufsfreigabe erstellt",
  },
  [GrantOperation.Request]: {
    listHeading: "Aktionsfreigaben",
    emptyListText: "Du hast gerade keine Aktionsfreigaben.",
    newGrantLabel: "Neue Aktionsfreigabe",
    granteeQuestion: "Wer darf Aktionen in deinem Spiel auslösen?",
    createdText: "Aktionsfreigabe erstellt",
  },
};
