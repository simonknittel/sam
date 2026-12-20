import { ActionResult } from "@sam-monorepo/domain";
import type {
  RelayActionAnswer,
  RelayActionRequest,
  RelayLiveFrame,
  RelayService,
} from "../src/context.js";

interface TestRelayServiceOptions {
  /** Each request fails like a relay service that cannot be reached */
  readonly fails?: boolean;
  /** The answer to each action request. By default `applied` on one runtime. */
  readonly actionAnswer?: RelayActionAnswer;
  /** The newest frame of each owner in the live lane. By default none. */
  readonly liveFrames?: Readonly<Record<string, RelayLiveFrame>>;
}

/** The runtime of the default answer to an action request */
export const TEST_RELAY_RUNTIME_ID = "5f0e2c4a-8b1d-4e3f-9a6c-2d7b1e0f4a3c";

/**
 * It records the disconnected users, the action requests and the viewers with
 * changed watch leases in the sequence of the calls
 */
export const createTestRelayService = ({
  fails = false,
  actionAnswer = {
    result: ActionResult.Applied,
    reason: null,
    runtimeId: TEST_RELAY_RUNTIME_ID,
  },
  liveFrames = {},
}: TestRelayServiceOptions = {}) => {
  const disconnectedUserIds: string[] = [];
  const actionRequests: RelayActionRequest[] = [];
  const changedViewerCitizenIds: string[] = [];

  const relay: RelayService = {
    webSocketUrl: new URL("wss://relay.example.com"),
    disconnectUser: async (userId) => {
      if (fails) throw new Error("The test relay service cannot be reached");

      disconnectedUserIds.push(userId);
    },
    requestAction: async (request) => {
      if (fails) throw new Error("The test relay service cannot be reached");

      actionRequests.push(request);
      return actionAnswer;
    },
    notifyWatchLeaseChange: async (viewerCitizenId) => {
      changedViewerCitizenIds.push(viewerCitizenId);
    },
    readNewestLiveFrame: async (ownerCitizenId) => {
      if (fails) throw new Error("The test relay service cannot be reached");

      return liveFrames[ownerCitizenId] ?? null;
    },
  };

  return {
    relay,
    disconnectedUserIds,
    actionRequests,
    changedViewerCitizenIds,
  };
};
