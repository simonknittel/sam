import { api, type RouterOutputs } from "@/trpc/react";

export type ActionRequestEntry =
  RouterOutputs["remoteControlProgram"]["listActionRequests"]["requests"][number];

const PAGE_SIZE = 25;

/**
 * The pages of the action log of the owner, the newest requests first (see
 * `listActionRequests()` of the application package). The list and the
 * results next to the actions share the query.
 */
export const useActionRequestLog = (ownerCitizenId: string) =>
  api.remoteControlProgram.listActionRequests.useInfiniteQuery(
    { owner_citizen_id: ownerCitizenId, limit: PAGE_SIZE },
    {
      getNextPageParam: (page) => page.nextCursor ?? undefined,
      retry: false,
    },
  );
