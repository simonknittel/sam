import "server-only";

import { getApiClient } from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { listOwnDesktopCompanionSignInsRoute } from "@sam-monorepo/api-contract/routes";

/**
 * The sign-ins of the desktop companion of the user, the newest first
 *
 * @throws ForbiddenError without a citizen, or for an admin who assumes the
 * user (`RemoteControlProgramErrorMessage`)
 */
export const getDesktopCompanionSignIns = withTrace(
  "getDesktopCompanionSignIns",
  async () => {
    const { signIns } = await getApiClient().request(
      listOwnDesktopCompanionSignInsRoute,
      {},
    );

    return signIns;
  },
);
