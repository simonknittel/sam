import { CapabilityId } from "./catalog.js";
import {
  TelemetryStreamResponseSchema,
  type TelemetryStreamResponse,
} from "./gameTelemetryProto/sc/game/telemetry/v1/api_pb.js";
import {
  ActorCrewRole,
  Countermeasures_CountermeasureType,
  type ActorContract,
  type ActorFrame,
  type ActorLocation,
  type ActorVitals,
  type Availability,
  type ContractDetails,
  type GameDebugInfo as GameDebugInfoFrame,
  type GameFrame,
  type Gauge,
  type LocationName,
  type VehicleFlightInstruments,
  type VehicleFlightSettings,
  type VehiclePowerState,
  type VehicleQuantumTravel,
  type VehicleState,
  type WeaponsFrame,
} from "./gameTelemetryProto/sc/game/telemetry/v1/types_pb.js";
import {
  checkStatePart,
  TrackedContractInFrame,
  type DerivedStateValues,
  type GrpcFrameMapping,
  type RefusedStateField,
} from "./grpcFrameMapping.js";
import { GRPC_FRAME_FIELD_SOURCES_V4 } from "./grpcFrameMappingV4FieldSources.js";
import { decodeProtobufMessage } from "./protobufWireFormat.js";
import {
  gameDebugInfoSchema,
  gameNamedIdSchema,
  LIFE_EVENT_TYPES,
  playerVitalsSchema,
  trackedContractSchema,
  vehicleStatusSchema,
  weaponsStatusSchema,
  type GameDebugInfo,
  type GameNamedId,
  type GameSessionValue,
  type LocationValue,
  type PlayerVitals,
  type StateValue,
  type StatValue,
  type TrackedContract,
  type VehicleStatus,
  type WeaponsStatus,
} from "./stateValues.js";

/**
 * Mapping version 4: the frames of `TelemetryStream` of Star Citizen 5.0 to
 * `player_status` version 4, `wallet_balance` version 1, `location` version
 * 1 and `game_session` version 1 (decisions 69 and 75). It reads the frames
 * with the code that `buf generate` generates from the official `.proto`
 * files (`gameTelemetryProto/`), whose comments tell the meaning and the units
 * of the fields. The shared test data of the gRPC frames
 * (`remote-control-program-fixtures/grpc-frames/cases-5.0.json`) contains the
 * expected values.
 */

/**
 * The game gives an altitude from this absolute value (in space the largest
 * float value), or a value that is not finite, when it has no altitude (the
 * rule of the SDK of the game). The comparison uses the limit as a 32-bit
 * float, like the values of the frame.
 */
const NO_ALTITUDE = Math.fround(1_000_000);

/** An absent text of proto3 is empty */
const toNullableText = (text: string | undefined) =>
  text === undefined || text === "" ? null : text;

const toAltitude = (altitude: number | undefined) =>
  altitude === undefined ||
  !Number.isFinite(altitude) ||
  Math.abs(altitude) >= NO_ALTITUDE
    ? null
    : altitude;

const toFiniteNumber = (value: number) =>
  Number.isFinite(value) ? value : null;

const mapStat = (gauge: Gauge | undefined): StatValue => ({
  current: gauge?.current ?? 0,
  maximum: gauge?.max ?? 0,
});

const mapLocationName = (locationName: LocationName): GameNamedId => ({
  id: locationName.id,
  name: locationName.displayName,
});

const mapPlayerVitals = (
  actor: ActorFrame,
  vitals: ActorVitals,
): PlayerVitals => {
  const state = actor.state;
  const environment = actor.environment;

  return {
    health: mapStat(vitals.health),
    oxygen: mapStat(vitals.oxygen),
    hunger: mapStat(vitals.hunger),
    thirst: mapStat(vitals.thirst),
    body_temperature: vitals.bodyTemperature?.current ?? 0,
    heart_rate: vitals.heartRate,
    gravity: vitals.gravity,
    pressure: vitals.pressure,
    intoxication_level: vitals.intoxicationLevel,
    locomotion: state?.locomotion ?? 0,
    crew_role: state?.crewRole ?? 0,
    seat_name: toNullableText(state?.seatName),
    outside_temperature: environment?.externalTemperature ?? 0,
    has_breathable_air: environment?.breathableAtmosphere ?? false,
    ambient_radiation_rate: environment?.ambientRadiationRate ?? 0,
    player_name: toNullableText(state?.playerName),
    operator_mode: state?.operatorMode ?? null,
    crime_stat: state?.crimeStat ?? 0,
  };
};

/**
 * Only the pilot seat has the counts. In a different seat, the game gives
 * the types without an amount, which is the same as 0: thus no counts.
 */
const mapCountermeasures = (
  weapons: WeaponsFrame | undefined,
  crewRole: ActorCrewRole,
) => {
  if (crewRole !== ActorCrewRole.PILOT || weapons === undefined) return null;

  const counts = { decoys: 0, noise: 0 };
  for (const countermeasure of weapons.countermeasures) {
    if (countermeasure.type === Countermeasures_CountermeasureType.DECOY)
      counts.decoys = countermeasure.amount;
    else if (countermeasure.type === Countermeasures_CountermeasureType.NOISE)
      counts.noise = countermeasure.amount;
  }
  return counts;
};

/** An absent message of a flight setting has both flags off */
const mapAvailability = (availability: Availability | undefined) => ({
  is_enabled: availability?.enabled ?? false,
  is_active: availability?.active ?? false,
});

const mapFlightSettings = (
  settings: VehicleFlightSettings | undefined,
): VehicleStatus["flight_settings"] => ({
  coupled: mapAvailability(settings?.ifcsCoupled),
  esp: mapAvailability(settings?.ifcsEsp),
  gravity_compensation: mapAvailability(settings?.ifcsGravityCompensation),
  g_safe: mapAvailability(settings?.ifcsGSafe),
  cruise_control: mapAvailability(settings?.ifcsCruiseMode),
  speed_limiter: mapAvailability(settings?.ifcsSpeedLimiter),
  proximity_assist: mapAvailability(settings?.ifcsProximityAssist),
  landing_proximity_assist: mapAvailability(
    settings?.ifcsProximityAssistLanding,
  ),
  stability_assist: mapAvailability(settings?.ifcsStability),
  ifcs_core: mapAvailability(settings?.ifcsCore),
  wind_compensation: mapAvailability(settings?.ifcsWindCompensation),
  command_behaviour: mapAvailability(settings?.ifcsCommandBehaviour),
  has_spacebrake_boost: settings?.ifcsSpacebreakEnablesBoost ?? false,
  has_g_safe_off_while_boosting: settings?.ifcsGSafeDisabledByBoost ?? false,
  has_advanced_hud_scm: settings?.advancedHudEnabledScm ?? false,
  has_advanced_hud_nav: settings?.advancedHudEnabledNav ?? false,
  has_advanced_hud_labels: settings?.advancedHudLabels ?? false,
  has_course_prediction: settings?.coursePrediction ?? false,
  has_light_amplification: settings?.flightLightAmplification ?? false,
});

const mapQuantumTravel = (
  quantumTravel: VehicleQuantumTravel,
): NonNullable<VehicleStatus["quantum_travel"]> => ({
  state: quantumTravel.state,
  spool: quantumTravel.spoolRatio,
  calibration: quantumTravel.calibrationRatio,
  destination:
    quantumTravel.destination === undefined
      ? null
      : mapLocationName(quantumTravel.destination),
  time_to_arrival_seconds: quantumTravel.etaSeconds ?? null,
  distance_meters: quantumTravel.remainingDistanceM ?? null,
});

/**
 * Without power of the thrusters, the game gives no hydrogen fuel. Proto3
 * reads the absent field as 0, thus 0 is an empty tank only with power.
 */
const mapHydrogenFuel = (
  instruments: VehicleFlightInstruments | undefined,
  power: VehiclePowerState | undefined,
) => {
  const hydrogenFuel = instruments?.hydrogenFuel ?? 0;
  return hydrogenFuel === 0 && !power?.engines ? null : hydrogenFuel;
};

const mapVehicle = (
  vehicle: VehicleState,
  weapons: WeaponsFrame | undefined,
  crewRole: ActorCrewRole,
): VehicleStatus => {
  const flightState = vehicle.flight?.state;
  const instruments = vehicle.flight?.instruments;
  const boost = instruments?.boost;
  const { power, doors, annunciators, masterMode, shields, quantumTravel } =
    vehicle;

  return {
    name: vehicle.name,
    class_name: vehicle.className,
    manufacturer: toNullableText(vehicle.manufacturer),
    type: vehicle.type,
    speed: instruments?.speed ?? 0,
    vertical_speed: toFiniteNumber(instruments?.verticalSpeedIndicator ?? 0),
    heading: instruments?.heading ?? 0,
    hydrogen_fuel: mapHydrogenFuel(instruments, power),
    quantum_fuel: instruments?.quantumFuel ?? null,
    boost: {
      is_engaged: boost?.engaged ?? false,
      output: boost?.output ?? 0,
      reserves: boost?.reserves ?? 0,
      is_critical: boost?.critical ?? false,
    },
    g_load: instruments?.gMeter?.current ?? null,
    g_load_peak: instruments?.gMeter?.max ?? null,
    altitude_above_ground: toAltitude(instruments?.radarAltitude),
    altitude_above_sea_level: toAltitude(instruments?.altitude),
    atmospheric_density: instruments?.atmosphericDensity ?? 0,
    countermeasures: mapCountermeasures(weapons, crewRole),
    power:
      power === undefined
        ? null
        : {
            main: power.powerplants,
            thrusters: power.engines,
            weapons: power.weapons,
            shields: power.shieldGenerators && power.shieldEmitters,
            coolers: power.coolers,
            life_support: power.lifeSupport,
            gravity_generators: power.gravityGenerators,
            sensors: power.sensors,
          },
    has_lights_on: vehicle.lightsEnabled,
    is_landed: flightState?.isLanded ?? false,
    landing_gear: flightState?.gear ?? null,
    vtol: flightState?.vtol ?? null,
    transformation: flightState?.transformation ?? null,
    doors:
      doors === undefined
        ? null
        : { open_state: doors.openState, lock_state: doors.lockState },
    annunciators:
      annunciators === undefined
        ? null
        : {
            power: annunciators.pwr,
            weapons: annunciators.wpn,
            thrusters: annunciators.thr,
            shields: annunciators.shld,
            coolers: annunciators.cool,
            quantum_drive: annunciators.qdrv,
            radar: annunciators.radr,
            proximity: annunciators.prox,
            hit: annunciators.hit,
            missile: annunciators.misl,
          },
    master_mode:
      masterMode === undefined
        ? null
        : { mode: masterMode.mode, is_spooled: masterMode.spooled },
    shields:
      shields === undefined
        ? null
        : { total: shields.level, faces: shields.faces },
    hull_health: vehicle.health ?? null,
    flight_settings: mapFlightSettings(vehicle.flight?.settings),
    quantum_travel:
      quantumTravel === undefined ? null : mapQuantumTravel(quantumTravel),
  };
};

const mapWeapons = (weapons: WeaponsFrame): WeaponsStatus => {
  const settings = weapons.settings;

  return {
    settings: {
      is_gimbal_locked: settings?.gimbalsLocked ?? false,
      has_staggered_fire: settings?.staggeredFire ?? false,
      has_pip_lag: settings?.useLagPips ?? false,
      has_pip_single: settings?.useSinglePips ?? false,
      has_pip_fade: settings?.useFadingPips ?? false,
      has_precision_lines: settings?.precisionLines ?? false,
      has_magnified_ui: settings?.magnifiedUi ?? false,
      has_fallback_convergence_distance:
        settings?.fallbackConvergenceDistance ?? false,
    },
    preset_index: weapons.presetIndex,
    preset_name: toNullableText(weapons.presetName),
    weapons: weapons.weapons.map((weapon) => ({
      name: weapon.name,
      is_powered: weapon.isPowered,
      is_ready: weapon.readyToFire,
      is_in_preset: weapon.containedInPreset,
    })),
  };
};

const mapContractDetails = (details: ContractDetails): TrackedContract => ({
  id: toNullableText(details.contractId),
  title: toNullableText(details.title),
  giver: toNullableText(details.giverName),
  objective: toNullableText(details.currentObjective?.text),
  objectives_completed: details.objectivesCompleted,
  objectives_total: details.objectivesTotal,
  // The schema refuses a time above `Number.MAX_SAFE_INTEGER`
  ends_at:
    details.endsAtUnixMs === undefined ? null : Number(details.endsAtUnixMs),
});

/**
 * A tracked contract has a revision above 0. The game sends the details once
 * for each revision.
 */
const getTrackedContractInFrame = (contract: ActorContract | undefined) => {
  if (contract === undefined || contract.revision === 0)
    return TrackedContractInFrame.None;
  return contract.details === undefined
    ? TrackedContractInFrame.WithoutDetails
    : TrackedContractInFrame.Details;
};

const mapLocation = (
  location: ActorLocation,
  refusedFields: RefusedStateField[],
): LocationValue => ({
  locations: location.hierarchy.map(mapLocationName),
  jurisdiction:
    location.jurisdiction === undefined
      ? null
      : checkStatePart(
          gameNamedIdSchema,
          mapLocationName(location.jurisdiction),
          CapabilityId.Location,
          ["value", "jurisdiction"],
          refusedFields,
        ),
  is_armistice_zone: location.armisticeZone,
});

const mapDebugInfo = (debugInfo: GameDebugInfoFrame): GameDebugInfo => ({
  frames_per_second: debugInfo.fps,
  frame_time_milliseconds: debugInfo.frameTimeMs,
  video_memory_used: debugInfo.vram?.usedMb ?? 0,
  video_memory_budget: debugInfo.vram?.budgetMb ?? 0,
  ping_milliseconds: debugInfo.network?.pingMs ?? 0,
  server_frames_per_second: debugInfo.server?.fps ?? 0,
  // The schema refuses a time above `Number.MAX_SAFE_INTEGER`
  universe_time: Number(debugInfo.universeTimeUnixMs),
  shard: toNullableText(debugInfo.shardId),
});

const mapGameSession = (
  game: GameFrame,
  refusedFields: RefusedStateField[],
): GameSessionValue => ({
  state: game.state,
  game_mode: toNullableText(game.gameMode),
  debug:
    game.debug === undefined
      ? null
      : checkStatePart(
          gameDebugInfoSchema,
          mapDebugInfo(game.debug),
          CapabilityId.GameSession,
          ["value", "debug"],
          refusedFields,
        ),
});

/** The last life event of the events of the frame */
const findLifeEvent = (events: TelemetryStreamResponse["events"]) =>
  events?.events
    .map(({ type }): number => type)
    .findLast((type) => LIFE_EVENT_TYPES.includes(type)) ?? null;

/**
 * The values of one frame:
 *
 * - Without the part of the actor (for example in the main menu): no
 *   `player_status`, no `wallet_balance` and no `location`.
 * - Without the vitals, or with a maximum health of 0: `vitals` is null.
 * - Without the state of the actor, or with a balance of 0: no
 *   `wallet_balance`. The game gives 0 while it does not know the balance
 *   (the rule of the SDK of the game).
 * - Without the location of the state, or with an empty hierarchy (the
 *   game does not know the location yet): no `location`.
 * - Without the part of the game: no `game_session`.
 * - `last_life_event` is always null: the relay fills it in (see
 *   `DerivedStateValues.lifeEvent`).
 *
 * A field of a part (`vitals`, `vehicle`, `weapons` and `tracked_contract`
 * of `player_status`, `jurisdiction` of `location` and `debug` of
 * `game_session`) outside of its schema makes only its part null. The other
 * parts stay.
 */
const deriveStateValues = (frame: Uint8Array): DerivedStateValues => {
  const { vehicle, weapons, events, actor, game } = decodeProtobufMessage(
    TelemetryStreamResponseSchema,
    frame,
  );

  const refusedFields: RefusedStateField[] = [];
  const values: StateValue[] = [];
  let trackedContract = TrackedContractInFrame.None;

  if (actor !== undefined) {
    const vitals =
      (actor.vitals?.health?.max ?? 0) > 0 ? actor.vitals : undefined;
    const crewRole = actor.state?.crewRole ?? ActorCrewRole.UNSPECIFIED;
    const contract = actor.state?.trackedContract;
    trackedContract = getTrackedContractInFrame(contract);
    const vehicleState = vehicle?.state;

    values.push({
      capability_id: CapabilityId.PlayerStatus,
      capability_version: 4,
      value: {
        vitals:
          vitals === undefined
            ? null
            : checkStatePart(
                playerVitalsSchema,
                mapPlayerVitals(actor, vitals),
                CapabilityId.PlayerStatus,
                ["value", "vitals"],
                refusedFields,
              ),
        vehicle:
          vehicleState === undefined
            ? null
            : checkStatePart(
                vehicleStatusSchema,
                mapVehicle(vehicleState, weapons, crewRole),
                CapabilityId.PlayerStatus,
                ["value", "vehicle"],
                refusedFields,
              ),
        weapons:
          weapons === undefined
            ? null
            : checkStatePart(
                weaponsStatusSchema,
                mapWeapons(weapons),
                CapabilityId.PlayerStatus,
                ["value", "weapons"],
                refusedFields,
              ),
        tracked_contract:
          trackedContract !== TrackedContractInFrame.Details ||
          !contract?.details
            ? null
            : checkStatePart(
                trackedContractSchema,
                mapContractDetails(contract.details),
                CapabilityId.PlayerStatus,
                ["value", "tracked_contract"],
                refusedFields,
              ),
        last_life_event: null,
      },
    });

    const state = actor.state;
    if (state !== undefined && state.uecBalance !== 0n)
      values.push({
        capability_id: CapabilityId.WalletBalance,
        capability_version: 1,
        // The schema refuses a balance above `Number.MAX_SAFE_INTEGER`
        value: { balance: Number(state.uecBalance) },
      });

    if (state?.location && state.location.hierarchy.length > 0)
      values.push({
        capability_id: CapabilityId.Location,
        capability_version: 1,
        value: mapLocation(state.location, refusedFields),
      });
  }

  if (game !== undefined)
    values.push({
      capability_id: CapabilityId.GameSession,
      capability_version: 1,
      value: mapGameSession(game, refusedFields),
    });

  return {
    values,
    refusedFields,
    trackedContract,
    lifeEvent: findLifeEvent(events),
    hasPlayer: actor !== undefined,
  };
};

export const GRPC_FRAME_MAPPING_V4: GrpcFrameMapping = {
  version: 4,
  frameDefinition: TelemetryStreamResponseSchema,
  fieldSources: GRPC_FRAME_FIELD_SOURCES_V4,
  deriveStateValues,
};
