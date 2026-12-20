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
  /** Increases with each lookup. A newer lookup replaces an older one. */
  readonly number: number;
  /** `Date.now()` at the start of the lookup */
  readonly startedAt: number;
  readonly viewers: WatchingViewers;
}

interface RunningLookup {
  readonly startedAt: number;
  readonly result: Promise<ViewerLookup>;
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
  /** The last lookup of each owner */
  readonly #lookups = new Map<string, RunningLookup>();
  /** The viewers of the last finished lookup of each owner */
  readonly #viewerIds = new Map<string, ReadonlySet<string>>();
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
   * @param notBefore A lookup that started before this time (`Date.now()`)
   * does not know a change of the watch leases. By default, a lookup can be
   * `VIEWER_REUSE_MILLISECONDS` old.
   */
  find(
    ownerCitizenId: string,
    notBefore = Date.now() - VIEWER_REUSE_MILLISECONDS + 1,
  ): Promise<ViewerLookup> {
    const lastLookup = this.#lookups.get(ownerCitizenId);
    if (lastLookup && lastLookup.startedAt >= notBefore)
      return lastLookup.result;

    const lookup: RunningLookup = {
      startedAt: Date.now(),
      result: this.#startLookup(ownerCitizenId),
    };
    this.#lookups.set(ownerCitizenId, lookup);
    const isLastLookup = () => this.#lookups.get(ownerCitizenId) === lookup;
    lookup.result.then(
      ({ viewers }) => {
        if (isLastLookup())
          this.#viewerIds.set(
            ownerCitizenId,
            new Set(
              Array.from(viewers.values()).flatMap((stateViewers) =>
                stateViewers.map(({ viewerCitizenId }) => viewerCitizenId),
              ),
            ),
          );
      },
      () => {
        // The next call starts a new lookup. Each caller handles the error.
        if (isLastLookup()) this.#lookups.delete(ownerCitizenId);
      },
    );
    return lookup.result;
  }

  async #startLookup(ownerCitizenId: string): Promise<ViewerLookup> {
    this.#lastNumber += 1;
    const number = this.#lastNumber;
    const startedAt = Date.now();

    return {
      number,
      startedAt,
      viewers: await this.#findWatchingViewers(this.#context, {
        ownerCitizenId,
        capabilityIds: STATE_CAPABILITY_IDS,
      }),
    };
  }

  /**
   * The owners of the list that a change of the watch leases of the viewer can
   * concern: the viewer watches them with a valid lease, or watched them at
   * their last lookup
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
          this.#viewerIds.get(ownerCitizenId)?.has(viewerCitizenId),
        ),
      ]),
    ];
  }

  /** When the owner has no connection any more */
  removeOwner(ownerCitizenId: string) {
    this.#lookups.delete(ownerCitizenId);
    this.#viewerIds.delete(ownerCitizenId);
  }
}
