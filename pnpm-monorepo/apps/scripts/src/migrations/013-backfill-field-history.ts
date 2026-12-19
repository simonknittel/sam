import { prisma } from "@sam-monorepo/database";
import type {
  Prisma,
  RemoteControlProgramGameSessionHistory,
  RemoteControlProgramLocationHistory,
  RemoteControlProgramPlayerStatusHistory,
  RemoteControlProgramRawFrame,
  RemoteControlProgramWalletBalanceHistory,
} from "@sam-monorepo/database/client";
import {
  CapabilityId,
  ConnectorId,
  listStateFieldEntries,
  packGrpcFrames,
  StateFieldContentKind,
  StateFieldRecorder,
  type StateCapabilityId,
  type StateFieldScalar,
} from "@sam-monorepo/domain";
import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { zstdCompress } from "node:zlib";

/**
 * Copies the history rows and the raw frames of the relay service up to
 * protocol 6 into the tables of the field history, the observation periods
 * and the frame blocks. The copied history keeps its precision of 30 seconds.
 *
 * Run it after the deployment of the relay service that writes the new
 * tables: then the old tables do not change any more.
 *
 * Usage:
 *   pnpm exec tsx src/migrations/013-backfill-field-history.ts
 *
 * Idempotent: the ids of the copied periods and blocks start with
 * `backfill-`. A run deletes the copies of an earlier run first. It does not
 * change the old tables and the rows of the relay service.
 */

const ID_PREFIX = "backfill-";

/**
 * The old relay service stored one row of each state every 30 seconds. After
 * a longer time without a row of any state, the game did not run.
 */
const MAXIMUM_PERIOD_GAP_MILLISECONDS = 90_000;

/**
 * After a longer time without a row of a state, while the other states have
 * rows, the state had no value, for example the balance in the main menu
 */
const MAXIMUM_STATE_GAP_MILLISECONDS = 45_000;

const READ_WINDOW_MILLISECONDS = 24 * 60 * 60 * 1_000;
const MINUTE_MILLISECONDS = 60_000;
const ROWS_PER_INSERT = 5_000;
const FRAMES_PER_READ = 2_000;
const DELETE_TIMEOUT_MILLISECONDS = 10 * MINUTE_MILLISECONDS;

const compress = promisify(zstdCompress);

const createId = (...parts: readonly unknown[]) =>
  `${ID_PREFIX}${createHash("sha256").update(JSON.stringify(parts)).digest("hex").slice(0, 32)}`;

type FieldPaths<Row> = Readonly<Partial<Record<keyof Row, string>>>;

/**
 * The column of each field. The columns with only a field of an old version
 * are missing: the raw frames keep their values.
 */
const PLAYER_STATUS_PATHS: FieldPaths<RemoteControlProgramPlayerStatusHistory> =
  {
    vitalsHealthCurrent: "vitals.health.current",
    vitalsHealthMaximum: "vitals.health.maximum",
    vitalsOxygenCurrent: "vitals.oxygen.current",
    vitalsOxygenMaximum: "vitals.oxygen.maximum",
    vitalsHungerCurrent: "vitals.hunger.current",
    vitalsHungerMaximum: "vitals.hunger.maximum",
    vitalsThirstCurrent: "vitals.thirst.current",
    vitalsThirstMaximum: "vitals.thirst.maximum",
    vitalsBodyTemperature: "vitals.body_temperature",
    vitalsHeartRate: "vitals.heart_rate",
    vitalsGravity: "vitals.gravity",
    vitalsPressure: "vitals.pressure",
    vitalsIntoxicationLevel: "vitals.intoxication_level",
    vitalsLocomotion: "vitals.locomotion",
    vitalsCrewRole: "vitals.crew_role",
    vitalsSeatName: "vitals.seat_name",
    vitalsOutsideTemperature: "vitals.outside_temperature",
    vitalsHasBreathableAir: "vitals.has_breathable_air",
    vitalsAmbientRadiationRate: "vitals.ambient_radiation_rate",
    vitalsPlayerName: "vitals.player_name",
    vitalsOperatorMode: "vitals.operator_mode",
    vitalsCrimeStat: "vitals.crime_stat",
    vehicleName: "vehicle.name",
    vehicleClassName: "vehicle.class_name",
    vehicleManufacturer: "vehicle.manufacturer",
    vehicleType: "vehicle.type",
    vehicleSpeed: "vehicle.speed",
    vehicleVerticalSpeed: "vehicle.vertical_speed",
    vehicleHeading: "vehicle.heading",
    vehicleHydrogenFuel: "vehicle.hydrogen_fuel",
    vehicleQuantumFuel: "vehicle.quantum_fuel",
    vehicleBoostIsEngaged: "vehicle.boost.is_engaged",
    vehicleBoostOutput: "vehicle.boost.output",
    vehicleBoostCapacity: "vehicle.boost.reserves",
    vehicleBoostIsCritical: "vehicle.boost.is_critical",
    vehicleGLoad: "vehicle.g_load",
    vehicleGLoadPeak: "vehicle.g_load_peak",
    vehicleAltitudeAboveGround: "vehicle.altitude_above_ground",
    vehicleAltitudeAboveSeaLevel: "vehicle.altitude_above_sea_level",
    vehicleAtmosphericDensity: "vehicle.atmospheric_density",
    vehicleCountermeasureDecoys: "vehicle.countermeasures.decoys",
    vehicleCountermeasureNoise: "vehicle.countermeasures.noise",
    vehiclePowerMain: "vehicle.power.main",
    vehiclePowerThrusters: "vehicle.power.thrusters",
    vehiclePowerWeapons: "vehicle.power.weapons",
    vehiclePowerShields: "vehicle.power.shields",
    vehiclePowerCoolers: "vehicle.power.coolers",
    vehiclePowerLifeSupport: "vehicle.power.life_support",
    vehiclePowerGravityGenerators: "vehicle.power.gravity_generators",
    vehiclePowerSensors: "vehicle.power.sensors",
    vehicleHasLightsOn: "vehicle.has_lights_on",
    vehicleIsLanded: "vehicle.is_landed",
    vehicleLandingGear: "vehicle.landing_gear",
    vehicleVtol: "vehicle.vtol",
    vehicleTransformation: "vehicle.transformation",
    vehicleDoors: "vehicle.doors.open_state",
    vehicleDoorsLockState: "vehicle.doors.lock_state",
    vehicleAnnunciators: "vehicle.annunciators",
    vehicleMasterMode: "vehicle.master_mode.mode",
    vehicleMasterModeIsSpooled: "vehicle.master_mode.is_spooled",
    vehicleShieldsTotal: "vehicle.shields.total",
    vehicleShieldsFaces: "vehicle.shields.faces",
    vehicleHullHealth: "vehicle.hull_health",
    vehicleFlightSettings: "vehicle.flight_settings",
    vehicleQuantumTravelState: "vehicle.quantum_travel.state",
    vehicleQuantumTravelSpool: "vehicle.quantum_travel.spool",
    vehicleQuantumTravelCalibration: "vehicle.quantum_travel.calibration",
    vehicleQuantumTravelDestinationId: "vehicle.quantum_travel.destination.id",
    vehicleQuantumTravelDestinationName:
      "vehicle.quantum_travel.destination.name",
    vehicleQuantumTravelTimeToArrivalSeconds:
      "vehicle.quantum_travel.time_to_arrival_seconds",
    vehicleQuantumTravelDistanceMeters:
      "vehicle.quantum_travel.distance_meters",
    weaponsSettingsIsGimbalLocked: "weapons.settings.is_gimbal_locked",
    weaponsSettingsHasStaggeredFire: "weapons.settings.has_staggered_fire",
    weaponsSettingsHasPipLag: "weapons.settings.has_pip_lag",
    weaponsSettingsHasPipSingle: "weapons.settings.has_pip_single",
    weaponsSettingsHasPipFade: "weapons.settings.has_pip_fade",
    weaponsSettingsHasPrecisionLines: "weapons.settings.has_precision_lines",
    weaponsSettingsHasUiScale: "weapons.settings.has_magnified_ui",
    weaponsSettingsHasFallbackConvergenceDistance:
      "weapons.settings.has_fallback_convergence_distance",
    weaponsPresetIndex: "weapons.preset_index",
    weaponsPresetName: "weapons.preset_name",
    weaponsWeapons: "weapons.weapons",
    trackedContractId: "tracked_contract.id",
    trackedContractTitle: "tracked_contract.title",
    trackedContractGiver: "tracked_contract.giver",
    trackedContractObjective: "tracked_contract.objective",
    trackedContractObjectivesCompleted: "tracked_contract.objectives_completed",
    trackedContractObjectivesTotal: "tracked_contract.objectives_total",
    trackedContractEndsAt: "tracked_contract.ends_at",
    lastLifeEventType: "last_life_event.type",
    lastLifeEventAt: "last_life_event.occurred_at",
  };

/** The vehicle name of version 1 is an entity id of the game, not a name */
const PLAYER_STATUS_1_PATHS: FieldPaths<RemoteControlProgramPlayerStatusHistory> =
  { ...PLAYER_STATUS_PATHS, vehicleName: undefined };

const WALLET_BALANCE_PATHS: FieldPaths<RemoteControlProgramWalletBalanceHistory> =
  { balance: "balance" };

const LOCATION_PATHS: FieldPaths<RemoteControlProgramLocationHistory> = {
  locations: "locations",
  jurisdictionId: "jurisdiction.id",
  jurisdictionName: "jurisdiction.name",
  isArmisticeZone: "is_armistice_zone",
};

const GAME_SESSION_PATHS: FieldPaths<RemoteControlProgramGameSessionHistory> = {
  state: "state",
  gameMode: "game_mode",
  debugFramesPerSecond: "debug.frames_per_second",
  debugFrameTimeMilliseconds: "debug.frame_time_milliseconds",
  debugVideoMemoryUsed: "debug.video_memory_used",
  debugVideoMemoryBudget: "debug.video_memory_budget",
  debugPingMilliseconds: "debug.ping_milliseconds",
  debugServerFramesPerSecond: "debug.server_frames_per_second",
  debugShard: "debug.shard",
};

/** The context that all rows of a period share */
interface PeriodContext {
  readonly connectorVersion: number;
  readonly mappingVersion: number;
  readonly gameEnvironment: string | null;
  readonly gameBuild: string | null;
}

interface HistoryRow extends PeriodContext {
  readonly observedAt: Date;
}

interface Observation extends HistoryRow {
  readonly capabilityId: StateCapabilityId;
  readonly values: ReadonlyMap<string, StateFieldScalar>;
}

/** The column with the milliseconds of a time. The other times are ISO 8601 texts. */
const MILLISECONDS_COLUMN: keyof RemoteControlProgramPlayerStatusHistory =
  "trackedContractEndsAt";

/** The value of a column in the format of the values of the states */
const toStateValuePart = (column: string, value: unknown): unknown => {
  if (value instanceof Date)
    return column === MILLISECONDS_COLUMN
      ? value.getTime()
      : value.toISOString();
  if (typeof value === "bigint") return Number(value);
  return value;
};

/** A column with JSON gives the fields below its path */
const getFieldValues = <Row extends object>(
  row: Row,
  paths: FieldPaths<Row>,
) => {
  const values = new Map<string, StateFieldScalar>();
  for (const [column, columnPath] of Object.entries<string | undefined>(paths))
    for (const { path, content } of listStateFieldEntries(
      toStateValuePart(column, row[column as keyof Row]),
    )) {
      if (
        columnPath === undefined ||
        content.kind !== StateFieldContentKind.Scalar
      )
        continue;
      const separator = path === "" || path.startsWith("[") ? "" : ".";
      values.set(`${columnPath}${separator}${path}`, content.value);
    }

  return values;
};

const toObservation = <Row extends HistoryRow>(
  capabilityId: StateCapabilityId,
  row: Row,
  paths: FieldPaths<Row>,
): Observation => ({
  capabilityId,
  observedAt: row.observedAt,
  connectorVersion: row.connectorVersion,
  mappingVersion: row.mappingVersion,
  gameEnvironment: row.gameEnvironment,
  gameBuild: row.gameBuild,
  values: getFieldValues(row, paths),
});

interface Runtime {
  readonly ownerId: string;
  readonly runtimeId: string;
}

/** The rows of the four states of a runtime in a time, in the order of their times */
const readObservations = async (
  { ownerId, runtimeId }: Runtime,
  start: Date,
  end: Date,
) => {
  const query = {
    where: { ownerId, runtimeId, observedAt: { gte: start, lt: end } },
    orderBy: { observedAt: "asc" },
  } as const;
  const [playerStatus, walletBalance, location, gameSession] =
    await Promise.all([
      prisma.remoteControlProgramPlayerStatusHistory.findMany(query),
      prisma.remoteControlProgramWalletBalanceHistory.findMany(query),
      prisma.remoteControlProgramLocationHistory.findMany(query),
      prisma.remoteControlProgramGameSessionHistory.findMany(query),
    ]);

  return [
    ...playerStatus.map((row) =>
      toObservation(
        CapabilityId.PlayerStatus,
        row,
        row.capabilityVersion === 1
          ? PLAYER_STATUS_1_PATHS
          : PLAYER_STATUS_PATHS,
      ),
    ),
    ...walletBalance.map((row) =>
      toObservation(CapabilityId.WalletBalance, row, WALLET_BALANCE_PATHS),
    ),
    ...location.map((row) =>
      toObservation(CapabilityId.Location, row, LOCATION_PATHS),
    ),
    ...gameSession.map((row) =>
      toObservation(CapabilityId.GameSession, row, GAME_SESSION_PATHS),
    ),
  ].toSorted(
    (first, second) => first.observedAt.getTime() - second.observedAt.getTime(),
  );
};

type HistoryRowInput = Prisma.RemoteControlProgramFieldHistoryCreateManyInput;

/** Builds the periods of one runtime and writes them */
class PeriodWriter {
  readonly #runtime: Runtime;
  #period: {
    readonly id: string;
    readonly context: PeriodContext;
    readonly startedAt: Date;
    endedAt: Date;
    readonly recorder: StateFieldRecorder;
    /** The last row of each state with a value */
    readonly lastObservedAt: Map<StateCapabilityId, Date>;
  } | null = null;
  readonly #rows: HistoryRowInput[] = [];
  periodCount = 0;
  rowCount = 0;

  constructor(runtime: Runtime) {
    this.#runtime = runtime;
  }

  /** The rows of the states of one moment. A moment has a minimum of one row. */
  async add(observations: readonly Observation[]) {
    const [observation] = observations;
    if (!observation) return;

    const { observedAt } = observation;
    const isSamePeriod =
      this.#period !== null &&
      observedAt.getTime() - this.#period.endedAt.getTime() <=
        MAXIMUM_PERIOD_GAP_MILLISECONDS &&
      (
        [
          "connectorVersion",
          "mappingVersion",
          "gameEnvironment",
          "gameBuild",
        ] as const
      ).every((key) => this.#period?.context[key] === observation[key]);
    if (!isSamePeriod) await this.finishPeriod();

    this.#period ??= {
      id: createId(
        this.#runtime.ownerId,
        this.#runtime.runtimeId,
        observedAt.toISOString(),
      ),
      context: observation,
      startedAt: observedAt,
      endedAt: observedAt,
      recorder: new StateFieldRecorder(),
      lastObservedAt: new Map(),
    };
    const { recorder, lastObservedAt } = this.#period;

    for (const { capabilityId, values } of observations) {
      this.#addRows(recorder.observeFields(capabilityId, values, observedAt));
      lastObservedAt.set(capabilityId, observedAt);
    }
    for (const [capabilityId, lastTime] of lastObservedAt)
      if (
        observedAt.getTime() - lastTime.getTime() >
        MAXIMUM_STATE_GAP_MILLISECONDS
      ) {
        this.#addRows(
          recorder.observeFields(capabilityId, new Map(), observedAt),
        );
        lastObservedAt.delete(capabilityId);
      }
    this.#period.endedAt = observedAt;
    if (this.#rows.length >= ROWS_PER_INSERT) await this.#writeRows();
  }

  #addRows(changes: ReturnType<StateFieldRecorder["observeFields"]>) {
    const period = this.#period;
    if (!period) throw new Error("A change needs a period");

    for (const { value, isPeriodStart, ...change } of changes)
      this.#rows.push({
        ...change,
        periodId: period.id,
        ownerId: this.#runtime.ownerId,
        // The first row of a state can be after the start of the period
        isPeriodStart:
          isPeriodStart &&
          change.observedAt.getTime() === period.startedAt.getTime(),
        numberValue: typeof value === "number" ? value : null,
        textValue: typeof value === "string" ? value : null,
        booleanValue: typeof value === "boolean" ? value : null,
      });
  }

  async #writeRows() {
    if (this.#rows.length === 0) return;

    const data = this.#rows.splice(0);
    const { count } = await prisma.remoteControlProgramFieldHistory.createMany({
      data,
    });
    this.rowCount += count;
  }

  async finishPeriod() {
    await this.#writeRows();
    const period = this.#period;
    if (!period) return;

    const { connectorVersion, mappingVersion, gameEnvironment, gameBuild } =
      period.context;
    await prisma.remoteControlProgramObservationPeriod.create({
      data: {
        id: period.id,
        ...this.#runtime,
        connectorId: ConnectorId.Grpc,
        connectorVersion,
        mappingVersion,
        gameEnvironment,
        gameBuild,
        startedAt: period.startedAt,
        endedAt: period.endedAt,
      },
    });
    this.periodCount += 1;
    this.#period = null;
  }
}

interface RuntimeTimes extends Runtime {
  readonly start: Date;
  readonly end: Date;
}

/** The runtimes of the four tables, with the times of their first and last row */
const findHistoryRuntimes = async (): Promise<RuntimeTimes[]> => {
  const query = {
    by: ["ownerId", "runtimeId"],
    _min: { observedAt: true },
    _max: { observedAt: true },
  } as const;
  const groups = (
    await Promise.all([
      prisma.remoteControlProgramPlayerStatusHistory.groupBy({
        ...query,
        by: [...query.by],
      }),
      prisma.remoteControlProgramWalletBalanceHistory.groupBy({
        ...query,
        by: [...query.by],
      }),
      prisma.remoteControlProgramLocationHistory.groupBy({
        ...query,
        by: [...query.by],
      }),
      prisma.remoteControlProgramGameSessionHistory.groupBy({
        ...query,
        by: [...query.by],
      }),
    ])
  ).flat();

  const runtimes = new Map<string, RuntimeTimes>();
  for (const { ownerId, runtimeId, _min, _max } of groups) {
    const start = _min.observedAt;
    const end = _max.observedAt;
    if (!start || !end) continue;

    const key = `${ownerId} ${runtimeId}`;
    const known = runtimes.get(key);
    runtimes.set(key, {
      ownerId,
      runtimeId,
      start: known && known.start < start ? known.start : start,
      end: known && known.end > end ? known.end : end,
    });
  }

  return Array.from(runtimes.values());
};

const backfillHistory = async () => {
  let observationCount = 0;
  let periodCount = 0;
  let rowCount = 0;

  for (const { start, end, ...runtime } of await findHistoryRuntimes()) {
    const writer = new PeriodWriter(runtime);
    for (
      let windowStart = start;
      windowStart <= end;
      windowStart = new Date(windowStart.getTime() + READ_WINDOW_MILLISECONDS)
    ) {
      const observations = await readObservations(
        runtime,
        windowStart,
        new Date(windowStart.getTime() + READ_WINDOW_MILLISECONDS),
      );
      for (const observationsOfMoment of Map.groupBy(
        observations,
        ({ observedAt }) => observedAt.getTime(),
      ).values())
        await writer.add(observationsOfMoment);
      observationCount += observations.length;
    }
    await writer.finishPeriod();
    periodCount += writer.periodCount;
    rowCount += writer.rowCount;
  }

  return { observationCount, periodCount, rowCount };
};

/** The frames of one block have the same key */
const getBlockKey = (frame: RemoteControlProgramRawFrame) =>
  JSON.stringify([
    frame.ownerId,
    frame.runtimeId,
    frame.connectorVersion,
    frame.gameEnvironment,
    frame.gameBuild,
    frame.gameVersion,
    Math.floor(frame.observedAt.getTime() / MINUTE_MILLISECONDS),
  ]);

const writeBlock = async (frames: readonly RemoteControlProgramRawFrame[]) => {
  const [first] = frames;
  const last = frames.at(-1);
  if (!first || !last) return;

  const block = await compress(
    packGrpcFrames(
      frames.map(({ observedAt, bytes }) => ({
        offsetMilliseconds: observedAt.getTime() - first.observedAt.getTime(),
        bytes,
      })),
    ),
  );
  await prisma.remoteControlProgramFrameBlock.create({
    data: {
      id: createId(getBlockKey(first), first.observedAt.toISOString()),
      ownerId: first.ownerId,
      runtimeId: first.runtimeId,
      connectorVersion: first.connectorVersion,
      gameEnvironment: first.gameEnvironment,
      gameBuild: first.gameBuild,
      gameVersion: first.gameVersion,
      frameCount: frames.length,
      startedAt: first.observedAt,
      endedAt: last.observedAt,
      receivedAt: last.receivedAt,
      block: Uint8Array.from(block),
      mergedAt: new Date(),
    },
    select: { id: true },
  });
};

const backfillFrames = async () => {
  let frameCount = 0;
  let blockCount = 0;
  const runtimes = await prisma.remoteControlProgramRawFrame.groupBy({
    by: ["ownerId", "runtimeId"],
  });

  for (const { ownerId, runtimeId } of runtimes) {
    let pending: RemoteControlProgramRawFrame[] = [];
    let after: Date | undefined;
    for (;;) {
      // The time is unique for a runtime
      const frames: RemoteControlProgramRawFrame[] =
        await prisma.remoteControlProgramRawFrame.findMany({
          where: { ownerId, runtimeId, observedAt: { gt: after } },
          orderBy: { observedAt: "asc" },
          take: FRAMES_PER_READ,
        });
      for (const frame of frames) {
        const [first] = pending;
        if (first && getBlockKey(first) !== getBlockKey(frame)) {
          await writeBlock(pending);
          blockCount += 1;
          pending = [];
        }
        pending.push(frame);
      }
      frameCount += frames.length;
      after = frames.at(-1)?.observedAt;
      if (frames.length < FRAMES_PER_READ) break;
    }
    if (pending.length > 0) {
      await writeBlock(pending);
      blockCount += 1;
    }
  }

  return { frameCount, blockCount };
};

const deleteEarlierRun = async () => {
  const isCopy = { startsWith: ID_PREFIX };
  await prisma.$transaction(
    async (transaction) => {
      // TimescaleDB decompresses the rows of the compressed chunks for this
      // delete, and refuses it above 100,000 rows. 0 removes the limit.
      await transaction.$executeRaw`SET LOCAL timescaledb.max_tuples_decompressed_per_dml_transaction = 0`;
      await transaction.remoteControlProgramFieldHistory.deleteMany({
        where: { periodId: isCopy },
      });
      await transaction.remoteControlProgramObservationPeriod.deleteMany({
        where: { id: isCopy },
      });
      await transaction.remoteControlProgramFrameBlock.deleteMany({
        where: { id: isCopy },
      });
    },
    { timeout: DELETE_TIMEOUT_MILLISECONDS },
  );
};

await deleteEarlierRun();
console.log("History:", await backfillHistory());
console.log("Raw frames:", await backfillFrames());
await prisma.$disconnect();
