import { api } from "@/trpc/react";
import {
  listDashboardGroupWidgets,
  type DashboardDocument,
} from "@sam-monorepo/domain";
import { useMemo } from "react";
import type { GroupCitizen } from "../../runtime/groupEntries";

export interface EditorGroupCitizens {
  /** The citizens who share with the owner. Null while they load. */
  readonly candidates: readonly GroupCitizen[] | null;
  readonly isCandidatesError: boolean;
  /** The citizens with a known name: the saved selection and the candidates */
  readonly citizens: readonly GroupCitizen[];
}

/**
 * The citizens that the group widgets of the editor can select, and the
 * names for the selection and the sample data. It reads the candidates only
 * for a document with group widgets.
 */
export const useEditorGroupCitizens = (
  savedCitizens: readonly GroupCitizen[],
  document: DashboardDocument,
): EditorGroupCitizens => {
  const hasGroupWidgets = document.pages.some(
    (page) => listDashboardGroupWidgets(page).length > 0,
  );
  const candidatesQuery = api.gameMfd.listGroupCandidates.useQuery(undefined, {
    enabled: hasGroupWidgets,
  });

  const candidates = useMemo(
    () =>
      candidatesQuery.data?.candidates.map(({ citizen }) => citizen) ?? null,
    [candidatesQuery.data],
  );
  const citizens = useMemo(
    () => [
      ...new Map(
        [...savedCitizens, ...(candidates ?? [])].map((citizen) => [
          citizen.id,
          citizen,
        ]),
      ).values(),
    ],
    [savedCitizens, candidates],
  );

  return {
    candidates,
    isCandidatesError: candidatesQuery.isError,
    citizens,
  };
};
