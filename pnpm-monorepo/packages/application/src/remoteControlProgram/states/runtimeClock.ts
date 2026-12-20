import { GRPC_CONNECTOR } from "@sam-monorepo/domain";

/** The two ways of the frames of a runtime to the relay service */
export enum FrameLane {
  /** `publishGrpcFrames()`: the relay service stores each frame */
  History = "history",
  /** `publishLiveGrpcFrames()`: the newest values, only for the viewers */
  Live = "live",
}

/**
 * The time of a frame on the clock of the machine. Both lanes send the same
 * frames with approximately the same time, thus it tells which frame is newer.
 */
export interface FrameTime {
  /** Increases when the clock of the machine goes back */
  readonly epoch: number;
  /** The milliseconds since 1970 */
  readonly milliseconds: number;
}

/** Older than each frame, for a value without a known frame */
export const UNKNOWN_FRAME_TIME: FrameTime = {
  epoch: -1,
  milliseconds: Number.NEGATIVE_INFINITY,
};

/**
 * The desktop companion calculates the times of the frames again for each
 * message, thus the same frame can have slightly different times. The game
 * sends one frame in approximately 50 ms.
 */
const SAME_FRAME_TOLERANCE_MILLISECONDS = 20;

export const isNewerFrame = (frame: FrameTime, other: FrameTime) =>
  frame.epoch > other.epoch ||
  (frame.epoch === other.epoch && frame.milliseconds > other.milliseconds);

/** `isNewerFrame()`, but false when the two times can be of the same frame */
export const isClearlyNewerFrame = (frame: FrameTime, other: FrameTime) =>
  isNewerFrame(frame, {
    ...other,
    milliseconds: other.milliseconds + SAME_FRAME_TOLERANCE_MILLISECONDS,
  });

/**
 * The clock difference is the lowest one of the messages in the current
 * period and in the period before it. Thus a period must have at least one
 * block of the history lane.
 */
const CLOCK_DIFFERENCE_PERIOD_MILLISECONDS =
  2 * GRPC_CONNECTOR.historyBlockMilliseconds;

interface ClockDifferencePeriod {
  readonly startedAt: number;
  minimumMilliseconds: number;
}

export interface ClockReading {
  readonly epoch: number;
  /** The clock of the relay service minus the clock of the machine */
  readonly differenceMilliseconds: number;
}

/**
 * The clock of the machine of one runtime, as the messages of both lanes show
 * it (see "Time" of `docs/architecture/remote-control-program/README.md`). The
 * lanes must have the same correction: the browser compares the times of the
 * delivered states with the times in the database.
 *
 * The difference between the arrival and `sent_at` of a message contains the
 * time of its delivery. Thus the lowest difference is the best one, and a late
 * message does not move the times.
 */
export class RuntimeClock {
  #epoch = 0;
  /** A lane sends its messages one after the other, thus its `sent_at` never goes back */
  readonly #lastSentTimes = new Map<FrameLane, number>();
  #currentPeriod: ClockDifferencePeriod | null = null;
  #previousPeriod: ClockDifferencePeriod | null = null;

  /**
   * Call it for each message of a lane, in the order of the messages
   *
   * @param sentTime `sent_at` of the message in milliseconds
   */
  observe(lane: FrameLane, sentTime: number, now: Date): ClockReading {
    if (
      sentTime < (this.#lastSentTimes.get(lane) ?? Number.NEGATIVE_INFINITY)
    ) {
      this.#epoch += 1;
      this.#lastSentTimes.clear();
      this.#currentPeriod = null;
      this.#previousPeriod = null;
    }
    this.#lastSentTimes.set(lane, sentTime);

    const arrivedAt = now.getTime();
    const differenceMilliseconds = arrivedAt - sentTime;
    if (
      this.#currentPeriod === null ||
      arrivedAt - this.#currentPeriod.startedAt >=
        CLOCK_DIFFERENCE_PERIOD_MILLISECONDS
    ) {
      // After a pause (for example without a connection), the clock of the machine can have a different time
      this.#previousPeriod =
        this.#currentPeriod !== null &&
        arrivedAt - this.#currentPeriod.startedAt <
          2 * CLOCK_DIFFERENCE_PERIOD_MILLISECONDS
          ? this.#currentPeriod
          : null;
      this.#currentPeriod = {
        startedAt: arrivedAt,
        minimumMilliseconds: differenceMilliseconds,
      };
    } else
      this.#currentPeriod.minimumMilliseconds = Math.min(
        this.#currentPeriod.minimumMilliseconds,
        differenceMilliseconds,
      );

    return {
      epoch: this.#epoch,
      differenceMilliseconds: Math.min(
        this.#currentPeriod.minimumMilliseconds,
        this.#previousPeriod?.minimumMilliseconds ?? Number.POSITIVE_INFINITY,
      ),
    };
  }
}
