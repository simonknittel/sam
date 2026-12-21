import { ProxyTracerProvider } from "@opentelemetry/api";
import {
  findWatchedOwners,
  findWatchingViewers,
  type ApplicationContext,
  type FindWatchingViewersInput,
  type WatchingViewers,
} from "@sam-monorepo/application";
import { STATE_CAPABILITY_IDS } from "@sam-monorepo/domain";

/**
 * The relay service reuses the viewers of an owner for this time after the
 * start of their lookup. The live lane gives some uploads each second, thus
 * one lookup serves many of them. A revoked grant or an ended watch lease stops
 * the states within seconds (principle 5).
 */
export const VIEWER_REUSE_MILLISECONDS = 2_000;

/** The viewers of all states of one owner, with their access and their intervals */
export interface ViewerLookup {
  /** `Date.now()` at the start of the lookup */
  readonly startedAt: number;
  readonly viewers: WatchingViewers;
  /** The viewers of at least one state */
  readonly viewerIds: ReadonlySet<string>;
}

interface FinishedLookup extends ViewerLookup {
  /** Increases with each lookup */
  readonly number: number;
}

interface RunningLookup {
  readonly startedAt: number;
  readonly result: Promise<ViewerLookup>;
}

/** The lookups of one connected owner */
interface OwnerLookups {
  /** Null after the failure of the last lookup: the next call starts a new one */
  last: RunningLookup | null;
  newest: FinishedLookup | null;
}

export interface StateViewersOptions {
  readonly context: ApplicationContext;
  /** For the tests. The default is the use case `findWatchingViewers`. */
  readonly findWatchingViewers?: (
    context: ApplicationContext,
    input: FindWatchingViewersInput,
  ) => Promise<WatchingViewers>;
}

/**
 * The viewers of the states of the connected owners, for the state delivery
 * and for the live lanes. The lookups repeat every 2 seconds for each owner
 * with a live lane, thus they record no trace spans.
 */
export class StateViewers {
  readonly #context: ApplicationContext;
  readonly #findWatchingViewers: typeof findWatchingViewers;
  readonly #owners = new Map<string, OwnerLookups>();
  #lastNumber = 0;

  constructor({
    context,
    findWatchingViewers: findViewers = findWatchingViewers,
  }: StateViewersOptions) {
    this.#context = {
      ...context,
      // Without a registered provider, the tracer records nothing
      tracer: new ProxyTracerProvider().getTracer("sam-relay"),
    };
    this.#findWatchingViewers = findViewers;
  }

  /**
   * The newest lookup of the owner. A lookup that started later can finish
   * earlier, thus the result can be newer than the lookup of the call.
   *
   * @param notBefore A lookup that started before this time (`Date.now()`)
   * does not know a change of the watch leases. By default, a lookup can be
   * `VIEWER_REUSE_MILLISECONDS` old.
   */
  find(
    ownerCitizenId: string,
    notBefore = Date.now() - VIEWER_REUSE_MILLISECONDS + 1,
  ): Promise<ViewerLookup> {
    const owner = this.#owners.get(ownerCitizenId) ?? {
      last: null,
      newest: null,
    };
    this.#owners.set(ownerCitizenId, owner);
    if (owner.last && owner.last.startedAt >= notBefore)
      return owner.last.result;

    const lookup: RunningLookup = {
      startedAt: Date.now(),
      result: this.#startLookup(ownerCitizenId, owner),
    };
    owner.last = lookup;
    lookup.result.catch(() => {
      // Each caller handles the error
      if (owner.last === lookup) owner.last = null;
    });
    return lookup.result;
  }

  async #startLookup(
    ownerCitizenId: string,
    owner: OwnerLookups,
  ): Promise<ViewerLookup> {
    this.#lastNumber += 1;
    const number = this.#lastNumber;
    const startedAt = Date.now();
    const viewers = await this.#findWatchingViewers(this.#context, {
      ownerCitizenId,
      capabilityIds: STATE_CAPABILITY_IDS,
    });
    if (owner.newest && owner.newest.number > number) return owner.newest;

    owner.newest = {
      number,
      startedAt,
      viewers,
      viewerIds: new Set(
        Array.from(viewers.values()).flatMap((stateViewers) =>
          stateViewers.map(({ viewerCitizenId }) => viewerCitizenId),
        ),
      ),
    };
    return owner.newest;
  }

  /**
   * The owners of the list that a change of the watch leases of the viewer can
   * concern: the viewer watches them with a valid lease, or watched them at
   * their newest lookup
   */
  async findOwnersOfViewer(
    viewerCitizenId: string,
    ownerCitizenIds: readonly string[],
  ) {
    const watchedOwnerIds = await findWatchedOwners(this.#context, {
      viewerCitizenId,
      capabilityIds: STATE_CAPABILITY_IDS,
      ownerCitizenIds,
    });
    return [
      ...new Set([
        ...watchedOwnerIds,
        ...ownerCitizenIds.filter((ownerCitizenId) =>
          this.#owners
            .get(ownerCitizenId)
            ?.newest?.viewerIds.has(viewerCitizenId),
        ),
      ]),
    ];
  }

  /** When the owner has no connection any more. A running lookup gives its result only to its callers. */
  removeOwner(ownerCitizenId: string) {
    this.#owners.delete(ownerCitizenId);
  }
}
