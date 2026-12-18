import { parseAsString } from "nuqs";

/** The state of the Game Telemetry Inspector in the URL */
export const inspectorSearchParams = {
  /**
   * The citizen id of the selected citizen. Without it: the viewer, and the
   * page adds the id of the viewer.
   */
  citizen: parseAsString,
};
