"use client";

import {
  createContext,
  use,
  useTransition,
  type ReactNode,
  type TransitionStartFunction,
} from "react";

type FilterTransition = readonly [
  isPending: boolean,
  startTransition: TransitionStartFunction,
];

const FilterTransitionContext = createContext<FilterTransition | null>(null);

interface Props {
  readonly children: ReactNode;
}

/**
 * One transition for the filters and the pagination of a page. While the
 * server renders a new filter or sort order, the pagination controls still
 * hold the cursors of the old render and stay disabled.
 */
export const FilterTransitionProvider = ({ children }: Props) => {
  const transition = useTransition();

  return (
    <FilterTransitionContext value={transition}>
      {children}
    </FilterTransitionContext>
  );
};

/** Outside of a `FilterTransitionProvider`, a transition of its own */
export const useFilterTransition = (): FilterTransition => {
  const ownTransition = useTransition();

  return use(FilterTransitionContext) ?? ownTransition;
};
