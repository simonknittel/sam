-- The Game Telemetry of Star Citizen 5.0: player_status version 2 and the
-- histories of the new states location and game_session (see "History" of
-- the concept).
--
-- player_status version 2 keeps the history table of version 1. The new
-- columns are nullable and have no default, thus the compressed chunks of
-- the hypertable stay as they are. The CHECK constraints apply to all rows:
-- TimescaleDB checks the rows of the compressed chunks without a
-- decompression. Each statement can run again after a failure.

-- AlterTable

ALTER TABLE "RemoteControlProgramPlayerStatusHistory"
  ADD COLUMN IF NOT EXISTS "vitalsPlayerName" TEXT,
  ADD COLUMN IF NOT EXISTS "vitalsOperatorMode" INTEGER,
  ADD COLUMN IF NOT EXISTS "vehicleManufacturer" TEXT,
  ADD COLUMN IF NOT EXISTS "vehicleIsLanded" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "vehicleLandingGear" INTEGER,
  ADD COLUMN IF NOT EXISTS "vehicleDoors" INTEGER,
  ADD COLUMN IF NOT EXISTS "vehicleMasterMode" INTEGER,
  ADD COLUMN IF NOT EXISTS "vehicleShieldsTotal" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "vehicleShieldsFaces" JSONB,
  ADD COLUMN IF NOT EXISTS "vehicleHullHealth" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "vehicleFlightSettingsIsCoupled" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "vehicleFlightSettingsHasGravityCompensation" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "vehicleFlightSettingsHasGSafe" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "vehicleFlightSettingsHasStickyThrottle" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "vehicleFlightSettingsHasSpeedLimiter" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "vehicleFlightSettingsHasAdvancedHud" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "vehicleFlightSettingsHasWindCompensation" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "vehicleFlightSettingsHasLightAmplification" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "vehicleQuantumTravelState" INTEGER,
  ADD COLUMN IF NOT EXISTS "vehicleQuantumTravelSpool" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "vehicleQuantumTravelCalibration" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "vehicleQuantumTravelDestinationId" TEXT,
  ADD COLUMN IF NOT EXISTS "vehicleQuantumTravelDestinationName" TEXT,
  ADD COLUMN IF NOT EXISTS "vehicleQuantumTravelTimeToArrivalSeconds" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "vehicleQuantumTravelDistanceMeters" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "weaponsSettingsIsGimbalLocked" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "weaponsSettingsHasStaggeredFire" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "weaponsSettingsHasPipLag" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "weaponsSettingsHasPipSingle" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "weaponsSettingsHasPipFade" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "weaponsSettingsHasPrecisionLines" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "weaponsSettingsHasUiScale" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "weaponsWeapons" JSONB,
  ADD COLUMN IF NOT EXISTS "trackedContractId" TEXT,
  ADD COLUMN IF NOT EXISTS "trackedContractTitle" TEXT,
  ADD COLUMN IF NOT EXISTS "trackedContractGiver" TEXT,
  ADD COLUMN IF NOT EXISTS "trackedContractObjective" TEXT;

-- Only a row of version 2 with vitals has the player name and the operator
-- mode. Both can be NULL with vitals.

ALTER TABLE "RemoteControlProgramPlayerStatusHistory" DROP CONSTRAINT IF EXISTS "RemoteControlProgramPlayerStatusHistory_vitals_version_2_check";
ALTER TABLE "RemoteControlProgramPlayerStatusHistory" ADD CONSTRAINT "RemoteControlProgramPlayerStatusHistory_vitals_version_2_check" CHECK (
  (
    "vitalsPlayerName" IS NULL
    AND "vitalsOperatorMode" IS NULL
  )
  OR (
    "capabilityVersion" = 2
    AND "vitalsHealthCurrent" IS NOT NULL
  )
);

-- Replaces the vehicle check of version 1. A row without a vehicle has no
-- vehicle values. A row with a vehicle has all vehicle values of its
-- version, except the altitude (the game gives none in space), the
-- countermeasures, the manufacturer and the destination, the time and the
-- distance of the quantum travel. The two counts of the countermeasures are
-- both NULL (the seat of the player does not control them) or both set, and
-- so are the id and the name of the destination.

ALTER TABLE "RemoteControlProgramPlayerStatusHistory" DROP CONSTRAINT IF EXISTS "RemoteControlProgramPlayerStatusHistory_vehicle_check";
ALTER TABLE "RemoteControlProgramPlayerStatusHistory" ADD CONSTRAINT "RemoteControlProgramPlayerStatusHistory_vehicle_check" CHECK (
  (
    "vehicleName" IS NULL
    AND "vehicleClassName" IS NULL
    AND "vehicleSpeed" IS NULL
    AND "vehicleHydrogenFuel" IS NULL
    AND "vehicleBoostCapacity" IS NULL
    AND "vehicleGLoad" IS NULL
    AND "vehiclePowerMain" IS NULL
    AND "vehiclePowerThrusters" IS NULL
    AND "vehiclePowerWeapons" IS NULL
    AND "vehiclePowerShields" IS NULL
    AND "vehicleHasLightsOn" IS NULL
    AND "vehicleAltitudeAboveGround" IS NULL
    AND "vehicleCountermeasureDecoys" IS NULL
    AND "vehicleCountermeasureNoise" IS NULL
    AND "vehicleIsDecoupled" IS NULL
    AND "vehicleMasterModeLamp" IS NULL
    AND "vehicleIsLanded" IS NULL
    AND "vehicleLandingGear" IS NULL
    AND "vehicleDoors" IS NULL
    AND "vehicleMasterMode" IS NULL
    AND "vehicleShieldsTotal" IS NULL
    AND "vehicleShieldsFaces" IS NULL
    AND "vehicleHullHealth" IS NULL
    AND "vehicleFlightSettingsIsCoupled" IS NULL
    AND "vehicleFlightSettingsHasGravityCompensation" IS NULL
    AND "vehicleFlightSettingsHasGSafe" IS NULL
    AND "vehicleFlightSettingsHasStickyThrottle" IS NULL
    AND "vehicleFlightSettingsHasSpeedLimiter" IS NULL
    AND "vehicleFlightSettingsHasAdvancedHud" IS NULL
    AND "vehicleFlightSettingsHasWindCompensation" IS NULL
    AND "vehicleFlightSettingsHasLightAmplification" IS NULL
    AND "vehicleQuantumTravelState" IS NULL
    AND "vehicleQuantumTravelSpool" IS NULL
    AND "vehicleQuantumTravelCalibration" IS NULL
    AND "vehicleManufacturer" IS NULL
    AND "vehicleQuantumTravelDestinationId" IS NULL
    AND "vehicleQuantumTravelDestinationName" IS NULL
    AND "vehicleQuantumTravelTimeToArrivalSeconds" IS NULL
    AND "vehicleQuantumTravelDistanceMeters" IS NULL
  )
  OR (
    "capabilityVersion" = 1
    AND "vehicleName" IS NOT NULL
    AND "vehicleClassName" IS NOT NULL
    AND "vehicleSpeed" IS NOT NULL
    AND "vehicleHydrogenFuel" IS NOT NULL
    AND "vehicleBoostCapacity" IS NOT NULL
    AND "vehicleGLoad" IS NOT NULL
    AND "vehiclePowerMain" IS NOT NULL
    AND "vehiclePowerThrusters" IS NOT NULL
    AND "vehiclePowerWeapons" IS NOT NULL
    AND "vehiclePowerShields" IS NOT NULL
    AND "vehicleHasLightsOn" IS NOT NULL
    AND "vehicleIsDecoupled" IS NOT NULL
    AND "vehicleMasterModeLamp" IS NOT NULL
    AND ("vehicleCountermeasureDecoys" IS NULL) = ("vehicleCountermeasureNoise" IS NULL)
    AND "vehicleIsLanded" IS NULL
    AND "vehicleLandingGear" IS NULL
    AND "vehicleDoors" IS NULL
    AND "vehicleMasterMode" IS NULL
    AND "vehicleShieldsTotal" IS NULL
    AND "vehicleShieldsFaces" IS NULL
    AND "vehicleHullHealth" IS NULL
    AND "vehicleFlightSettingsIsCoupled" IS NULL
    AND "vehicleFlightSettingsHasGravityCompensation" IS NULL
    AND "vehicleFlightSettingsHasGSafe" IS NULL
    AND "vehicleFlightSettingsHasStickyThrottle" IS NULL
    AND "vehicleFlightSettingsHasSpeedLimiter" IS NULL
    AND "vehicleFlightSettingsHasAdvancedHud" IS NULL
    AND "vehicleFlightSettingsHasWindCompensation" IS NULL
    AND "vehicleFlightSettingsHasLightAmplification" IS NULL
    AND "vehicleQuantumTravelState" IS NULL
    AND "vehicleQuantumTravelSpool" IS NULL
    AND "vehicleQuantumTravelCalibration" IS NULL
    AND "vehicleManufacturer" IS NULL
    AND "vehicleQuantumTravelDestinationId" IS NULL
    AND "vehicleQuantumTravelDestinationName" IS NULL
    AND "vehicleQuantumTravelTimeToArrivalSeconds" IS NULL
    AND "vehicleQuantumTravelDistanceMeters" IS NULL
  )
  OR (
    "capabilityVersion" = 2
    AND "vehicleName" IS NOT NULL
    AND "vehicleClassName" IS NOT NULL
    AND "vehicleSpeed" IS NOT NULL
    AND "vehicleHydrogenFuel" IS NOT NULL
    AND "vehicleBoostCapacity" IS NOT NULL
    AND "vehicleGLoad" IS NOT NULL
    AND "vehiclePowerMain" IS NOT NULL
    AND "vehiclePowerThrusters" IS NOT NULL
    AND "vehiclePowerWeapons" IS NOT NULL
    AND "vehiclePowerShields" IS NOT NULL
    AND "vehicleHasLightsOn" IS NOT NULL
    AND "vehicleIsLanded" IS NOT NULL
    AND "vehicleLandingGear" IS NOT NULL
    AND "vehicleDoors" IS NOT NULL
    AND "vehicleMasterMode" IS NOT NULL
    AND "vehicleShieldsTotal" IS NOT NULL
    AND "vehicleShieldsFaces" IS NOT NULL
    AND "vehicleHullHealth" IS NOT NULL
    AND "vehicleFlightSettingsIsCoupled" IS NOT NULL
    AND "vehicleFlightSettingsHasGravityCompensation" IS NOT NULL
    AND "vehicleFlightSettingsHasGSafe" IS NOT NULL
    AND "vehicleFlightSettingsHasStickyThrottle" IS NOT NULL
    AND "vehicleFlightSettingsHasSpeedLimiter" IS NOT NULL
    AND "vehicleFlightSettingsHasAdvancedHud" IS NOT NULL
    AND "vehicleFlightSettingsHasWindCompensation" IS NOT NULL
    AND "vehicleFlightSettingsHasLightAmplification" IS NOT NULL
    AND "vehicleQuantumTravelState" IS NOT NULL
    AND "vehicleQuantumTravelSpool" IS NOT NULL
    AND "vehicleQuantumTravelCalibration" IS NOT NULL
    AND ("vehicleCountermeasureDecoys" IS NULL) = ("vehicleCountermeasureNoise" IS NULL)
    AND ("vehicleQuantumTravelDestinationId" IS NULL) = ("vehicleQuantumTravelDestinationName" IS NULL)
    AND jsonb_typeof("vehicleShieldsFaces") = 'array'
    AND "vehicleIsDecoupled" IS NULL
    AND "vehicleMasterModeLamp" IS NULL
  )
);

-- A row has all weapons values or none. Only version 2 has weapons.

ALTER TABLE "RemoteControlProgramPlayerStatusHistory" DROP CONSTRAINT IF EXISTS "RemoteControlProgramPlayerStatusHistory_weapons_check";
ALTER TABLE "RemoteControlProgramPlayerStatusHistory" ADD CONSTRAINT "RemoteControlProgramPlayerStatusHistory_weapons_check" CHECK (
  (
    "weaponsSettingsIsGimbalLocked" IS NULL
    AND "weaponsSettingsHasStaggeredFire" IS NULL
    AND "weaponsSettingsHasPipLag" IS NULL
    AND "weaponsSettingsHasPipSingle" IS NULL
    AND "weaponsSettingsHasPipFade" IS NULL
    AND "weaponsSettingsHasPrecisionLines" IS NULL
    AND "weaponsSettingsHasUiScale" IS NULL
    AND "weaponsWeapons" IS NULL
  )
  OR (
    "capabilityVersion" = 2
    AND "weaponsSettingsIsGimbalLocked" IS NOT NULL
    AND "weaponsSettingsHasStaggeredFire" IS NOT NULL
    AND "weaponsSettingsHasPipLag" IS NOT NULL
    AND "weaponsSettingsHasPipSingle" IS NOT NULL
    AND "weaponsSettingsHasPipFade" IS NOT NULL
    AND "weaponsSettingsHasPrecisionLines" IS NOT NULL
    AND "weaponsSettingsHasUiScale" IS NOT NULL
    AND "weaponsWeapons" IS NOT NULL
    AND jsonb_typeof("weaponsWeapons") = 'array'
  )
);

-- A row has all values of the tracked contract except the objective, which
-- the game does not always give, or none. Only version 2 has a tracked
-- contract.

ALTER TABLE "RemoteControlProgramPlayerStatusHistory" DROP CONSTRAINT IF EXISTS "RemoteControlProgramPlayerStatusHistory_tracked_contract_check";
ALTER TABLE "RemoteControlProgramPlayerStatusHistory" ADD CONSTRAINT "RemoteControlProgramPlayerStatusHistory_tracked_contract_check" CHECK (
  (
    "trackedContractId" IS NULL
    AND "trackedContractTitle" IS NULL
    AND "trackedContractGiver" IS NULL
    AND "trackedContractObjective" IS NULL
  )
  OR (
    "capabilityVersion" = 2
    AND "trackedContractId" IS NOT NULL
    AND "trackedContractTitle" IS NOT NULL
    AND "trackedContractGiver" IS NOT NULL
  )
);

-- The history of location

-- CreateTable

CREATE TABLE IF NOT EXISTS "RemoteControlProgramLocationHistory" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "runtimeId" UUID NOT NULL,
    "connectorId" TEXT NOT NULL,
    "connectorVersion" INTEGER NOT NULL,
    "capabilityVersion" INTEGER NOT NULL,
    "mappingVersion" INTEGER NOT NULL,
    "gameEnvironment" TEXT,
    "gameBuild" TEXT,
    "observedAt" TIMESTAMPTZ(3) NOT NULL,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL,
    "locations" JSONB NOT NULL,
    "jurisdictionId" TEXT,
    "jurisdictionName" TEXT,
    "isArmisticeZone" BOOLEAN NOT NULL,

    CONSTRAINT "RemoteControlProgramLocationHistory_pkey" PRIMARY KEY ("id","observedAt")
);

-- CreateIndex

CREATE INDEX IF NOT EXISTS "RemoteControlProgramLocationHistory_ownerId_observedAt_idx" ON "RemoteControlProgramLocationHistory"("ownerId", "observedAt");

-- The locations are a JSON array. The id and the name of the jurisdiction
-- are both NULL (the game gives no jurisdiction) or both set.

ALTER TABLE "RemoteControlProgramLocationHistory" DROP CONSTRAINT IF EXISTS "RemoteControlProgramLocationHistory_location_check";
ALTER TABLE "RemoteControlProgramLocationHistory" ADD CONSTRAINT "RemoteControlProgramLocationHistory_location_check" CHECK (
  jsonb_typeof("locations") = 'array'
  AND ("jurisdictionId" IS NULL) = ("jurisdictionName" IS NULL)
);

-- The hypertable and its compression, like the history tables of the
-- migration remote_control_program_states: chunks of 7 days, no default
-- index on the time, one segment for each owner, and the compression of each
-- chunk whose time range ended more than 7 days ago. The table is empty,
-- thus the call moves no data.

SELECT create_hypertable(
  '"RemoteControlProgramLocationHistory"',
  by_range('observedAt', INTERVAL '7 days'),
  create_default_indexes => false,
  if_not_exists => true
);

ALTER TABLE "RemoteControlProgramLocationHistory" SET (
  timescaledb.enable_columnstore,
  timescaledb.segmentby = '"ownerId"',
  timescaledb.orderby = '"observedAt" DESC'
);

CALL add_columnstore_policy('"RemoteControlProgramLocationHistory"', after => INTERVAL '7 days', if_not_exists => true);

-- The history of game_session

-- CreateTable

CREATE TABLE IF NOT EXISTS "RemoteControlProgramGameSessionHistory" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "runtimeId" UUID NOT NULL,
    "connectorId" TEXT NOT NULL,
    "connectorVersion" INTEGER NOT NULL,
    "capabilityVersion" INTEGER NOT NULL,
    "mappingVersion" INTEGER NOT NULL,
    "gameEnvironment" TEXT,
    "gameBuild" TEXT,
    "observedAt" TIMESTAMPTZ(3) NOT NULL,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL,
    "state" INTEGER NOT NULL,
    "gameMode" TEXT,
    "debugFramesPerSecond" DOUBLE PRECISION,
    "debugFrameTimeMilliseconds" DOUBLE PRECISION,
    "debugVideoMemoryUsed" INTEGER,
    "debugVideoMemoryBudget" INTEGER,
    "debugPingMilliseconds" DOUBLE PRECISION,
    "debugServerFramesPerSecond" DOUBLE PRECISION,
    "debugUniverseTime" BIGINT,
    "debugShard" TEXT,

    CONSTRAINT "RemoteControlProgramGameSessionHistory_pkey" PRIMARY KEY ("id","observedAt")
);

-- CreateIndex

CREATE INDEX IF NOT EXISTS "RemoteControlProgramGameSessionHistory_ownerId_observedAt_idx" ON "RemoteControlProgramGameSessionHistory"("ownerId", "observedAt");

-- A row without the debug info has no debug values. A row with the debug
-- info has all debug values, except the shard, which the game does not
-- always give.

ALTER TABLE "RemoteControlProgramGameSessionHistory" DROP CONSTRAINT IF EXISTS "RemoteControlProgramGameSessionHistory_debug_check";
ALTER TABLE "RemoteControlProgramGameSessionHistory" ADD CONSTRAINT "RemoteControlProgramGameSessionHistory_debug_check" CHECK (
  (
    "debugFramesPerSecond" IS NULL
    AND "debugFrameTimeMilliseconds" IS NULL
    AND "debugVideoMemoryUsed" IS NULL
    AND "debugVideoMemoryBudget" IS NULL
    AND "debugPingMilliseconds" IS NULL
    AND "debugServerFramesPerSecond" IS NULL
    AND "debugUniverseTime" IS NULL
    AND "debugShard" IS NULL
  )
  OR (
    "debugFramesPerSecond" IS NOT NULL
    AND "debugFrameTimeMilliseconds" IS NOT NULL
    AND "debugVideoMemoryUsed" IS NOT NULL
    AND "debugVideoMemoryBudget" IS NOT NULL
    AND "debugPingMilliseconds" IS NOT NULL
    AND "debugServerFramesPerSecond" IS NOT NULL
    AND "debugUniverseTime" IS NOT NULL
  )
);

-- The hypertable and its compression, like the history of location

SELECT create_hypertable(
  '"RemoteControlProgramGameSessionHistory"',
  by_range('observedAt', INTERVAL '7 days'),
  create_default_indexes => false,
  if_not_exists => true
);

ALTER TABLE "RemoteControlProgramGameSessionHistory" SET (
  timescaledb.enable_columnstore,
  timescaledb.segmentby = '"ownerId"',
  timescaledb.orderby = '"observedAt" DESC'
);

CALL add_columnstore_policy('"RemoteControlProgramGameSessionHistory"', after => INTERVAL '7 days', if_not_exists => true);
