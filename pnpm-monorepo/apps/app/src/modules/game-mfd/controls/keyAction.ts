import type { GameActionName } from "@sam-monorepo/domain";
import type { ActionReading } from "./gameControls";

interface Options {
  /** The action of the key */
  readonly actionName: GameActionName;
  readonly holdMilliseconds: number | null;
  readonly reading: ActionReading | null;
  readonly canRequestAction: (actionName: GameActionName) => boolean;
}

/**
 * The action that a key sends: the action for the wanted position, because
 * the shown position can be old, else the action of the key. The hold time
 * belongs to the action that the user selected. A grant for actions names
 * single actions, thus it can allow only one of the two. Null: the grants
 * allow neither.
 */
export const getRequestedActionName = ({
  actionName,
  holdMilliseconds,
  reading,
  canRequestAction,
}: Options) => {
  const wantedActionName =
    holdMilliseconds === null && reading
      ? reading.requestedActionName
      : actionName;

  return (
    [wantedActionName, actionName].find((name) => canRequestAction(name)) ??
    null
  );
};
