import {
  GAME_ACTION_CATEGORIES,
  GAME_ACTIONS,
  type GameActionCategory,
  type StateCapabilityId,
} from "@sam-monorepo/domain";

/** The anchors of the table of contents */
export const INSPECTOR_SECTION_IDS = {
  data: "daten",
  rawFrame: "rohdaten",
  actions: "aktionen",
  actionLog: "protokoll",
} as const;

export const getStateSectionId = (capabilityId: StateCapabilityId) =>
  `${INSPECTOR_SECTION_IDS.data}-${capabilityId}`;

const ACTIONS_BY_CATEGORY = Map.groupBy(
  GAME_ACTIONS,
  (action): GameActionCategory => action.category,
);

/** The categories with actions, in the order of the game */
export const ACTION_CATEGORIES: readonly {
  readonly category: GameActionCategory;
  readonly actions: readonly (typeof GAME_ACTIONS)[number][];
}[] = GAME_ACTION_CATEGORIES.flatMap((category: GameActionCategory) => {
  const actions = ACTIONS_BY_CATEGORY.get(category) ?? [];
  return actions.length > 0 ? [{ category, actions }] : [];
});
