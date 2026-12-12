import { getRequestActor } from "@/modules/application";

/**
 * The citizen picker reads all citizens, which needs `citizen;read`. Without
 * it, the controls that need a citizen picker stay hidden.
 */
export const canChooseCitizens = async () =>
  (await getRequestActor()).authorize("citizen", "read");
