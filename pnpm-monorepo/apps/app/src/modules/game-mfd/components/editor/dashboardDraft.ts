import type { GameMfdDashboardDetails } from "@sam-monorepo/application";

/** The configuration with the changes that are not saved */
export type DashboardDraft = Pick<
  GameMfdDashboardDetails,
  "name" | "accentColor" | "spacing" | "document"
>;

export type ChangeDraft = (
  change: (draft: DashboardDraft) => DashboardDraft,
) => void;

/** Why the server would refuse the draft. Null: the user can save it. */
export const getDraftProblem = ({
  name,
  document,
}: DashboardDraft): string | null => {
  if (!name.trim()) return "Gib dem Dashboard einen Namen.";
  if (document.pages.some((page) => !page.name.trim()))
    return "Gib jeder Seite einen Namen.";

  return null;
};
