import { useAuthentication } from "@/modules/auth/hooks/useAuthentication";
import { useChannelsContext } from "@/modules/pusher/components/ChannelsContext";
import { api } from "@/trpc/react";
import {
  getRemoteControlProgramChannelName,
  type StateCapabilityId,
} from "@sam-monorepo/domain";
import { useNow } from "next-intl";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ConsumerProblem } from "./consumerProblem";
import {
  CurrentStateStatus,
  getCurrentStateView,
  type CurrentStateView,
} from "./currentStates";
import {
  CurrentStatesConsumer,
  type TrpcClient,
  type WatchCurrentStatesProcedure,
} from "./CurrentStatesConsumer";
import { watchRealtimeChannel } from "./realtimeChannel";

/**
 * The stale state and the ages change with the time. The control UIs show
 * the ages in seconds.
 */
const CLOCK_INTERVAL_MILLISECONDS = 1_000;

export interface CurrentStates {
  /** The status and the value of one state of one owner at `now` */
  readonly getState: <Id extends StateCapabilityId>(
    ownerCitizenId: string,
    capabilityId: Id,
  ) => CurrentStateView<Id>;
  /**
   * The time of SAM for the stale state and the ages: the clock of the
   * browser with the offset of the last snapshot
   */
  readonly now: Date;
  readonly problem: ConsumerProblem | null;
}

/**
 * The consumer client of the states for a control UI, for example the
 * lineup status (see "Delivery to the consumers" of
 * `docs/architecture/remote-control-program/README.md`). It gives the access and the
 * current value of each owner and capability, and marks a value as stale
 * after the stale time of its capability, on the time of SAM. See
 * `CurrentStatesConsumer` for the reads of the relay.
 *
 * Use it in one component of a control UI, and give its value to the other
 * components: each use registers its own watch leases. Give the lists in a
 * stable order: the hook compares them by their items. A maximum of
 * `MAXIMUM_WATCHED_OWNERS` owners. `createProcedure` gives the procedure
 * of the control UI; the hook calls it once.
 */
export const useCurrentStates = (
  ownerCitizenIds: readonly string[],
  capabilityIds: readonly StateCapabilityId[],
  createProcedure: (client: TrpcClient) => WatchCurrentStatesProcedure,
): CurrentStates => {
  const authentication = useAuthentication();
  const ownCitizenId = authentication
    ? (authentication.session.entity?.id ?? null)
    : null;

  const utils = api.useUtils();
  const { client: realtimeClient } = useChannelsContext();
  const browserNow = useNow({ updateInterval: CLOCK_INTERVAL_MILLISECONDS });

  const [consumer] = useState(
    () =>
      new CurrentStatesConsumer(utils.client, createProcedure(utils.client), {
        ownerCitizenIds,
        capabilityIds,
      }),
  );
  const state = useSyncExternalStore(
    consumer.subscribe,
    consumer.getSnapshot,
    consumer.getServerSnapshot,
  );

  useEffect(() => {
    consumer.setScope({ ownerCitizenIds, capabilityIds });
  }, [consumer, ownerCitizenIds, capabilityIds]);

  // Before the start: when the channel is already subscribed, the first request makes the leases
  useEffect(() => {
    if (realtimeClient === null || ownCitizenId === null) return;

    return consumer.connectChannel((handlers) =>
      watchRealtimeChannel(
        realtimeClient,
        getRemoteControlProgramChannelName(ownCitizenId),
        handlers,
      ),
    );
  }, [consumer, realtimeClient, ownCitizenId]);

  useEffect(() => {
    if (ownCitizenId === null) return;

    consumer.start();
    return () => {
      consumer.stop();
    };
  }, [consumer, ownCitizenId]);

  // The use cases refuse each read without a citizen
  const problem =
    ownCitizenId === null ? ConsumerProblem.Forbidden : state.problem;
  const now = new Date(
    browserNow.getTime() + state.serverClockOffsetMilliseconds,
  );

  return {
    getState: (ownerCitizenId, capabilityId) =>
      state.scope.ownerCitizenIds.includes(ownerCitizenId) &&
      state.scope.capabilityIds.includes(capabilityId)
        ? getCurrentStateView(state.store, ownerCitizenId, capabilityId, {
            now,
            hasProblem: problem !== null,
          })
        : // For example an owner above the maximum
          { status: CurrentStateStatus.Unavailable, state: null },
    now,
    problem,
  };
};
