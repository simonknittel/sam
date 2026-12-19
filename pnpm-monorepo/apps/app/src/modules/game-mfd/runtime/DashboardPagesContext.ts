import { createContext, useContext } from "react";

/** The pages of the dashboard, for the page switcher */
export interface DashboardPages {
  readonly pages: readonly { readonly id: string; readonly name: string }[];
  readonly currentPageId: string;
  readonly openPage: (pageId: string) => void;
  /** Null: no page has a situation, thus there is nothing to switch */
  readonly isAutomatic: boolean | null;
  readonly setIsAutomatic: (isAutomatic: boolean) => void;
}

const DashboardPagesContext = createContext<DashboardPages | null>(null);

export const DashboardPagesProvider = DashboardPagesContext;

export const useDashboardPages = () => {
  const pages = useContext(DashboardPagesContext);
  if (!pages) throw new Error("The page switcher needs the dashboard pages");

  return pages;
};
