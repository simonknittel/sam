-- player_status version 3: the official definitions of the Game Telemetry
-- of Star Citizen 5.0 and the last life event (decisions 69 and 70 of the
-- concept).
--
-- Version 3 keeps the history table of the versions 1 and 2. A column of
-- version 2 keeps its field of the game: `vehicleBoostCapacity` has
-- `boost.reserves`, `vehicleDoors` has `doors.open_state`, and
-- `weaponsSettingsHasUiScale` has `has_magnified_ui`. The flight settings
-- and the annunciators of version 3 are JSON objects. The new columns are
-- nullable and have no default, thus the compressed chunks of the
-- hypertable stay as they are. The CHECK constraints apply to all rows:
-- TimescaleDB checks the rows of the compressed chunks without a
-- decompression. Each statement can run again after a failure.

-- AlterTable

ALTER TABLE "RemoteControlProgramPlayerStatusHistory"
  ADD COLUMN IF NOT EXISTS "vitalsIntoxicationLevel" INTEGER,
  ADD COLUMN IF NOT EXISTS "vitalsAmbientRadiationRate" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "vitalsCrimeStat" INTEGER,
  ADD COLUMN IF NOT EXISTS "vehicleType" INTEGER,
  ADD COLUMN IF NOT EXISTS "vehicleVerticalSpeed" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "vehicleHeading" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "vehicleQuantumFuel" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "vehicleBoostIsEngaged" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "vehicleBoostOutput" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "vehicleBoostIsCritical" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "vehicleGLoadPeak" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "vehicleAltitudeAboveSeaLevel" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "vehicleAtmosphericDensity" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "vehiclePowerCoolers" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "vehiclePowerLifeSupport" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "vehiclePowerGravityGenerators" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "vehiclePowerSensors" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "vehicleVtol" INTEGER,
  ADD COLUMN IF NOT EXISTS "vehicleTransformation" INTEGER,
  ADD COLUMN IF NOT EXISTS "vehicleDoorsLockState" INTEGER,
  ADD COLUMN IF NOT EXISTS "vehicleAnnunciators" JSONB,
  ADD COLUMN IF NOT EXISTS "vehicleMasterModeIsSpooled" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "vehicleFlightSettings" JSONB,
  ADD COLUMN IF NOT EXISTS "weaponsSettingsHasFallbackConvergenceDistance" BOOLEAN,
  ADD COLUMN IF NOT EXISTS "weaponsPresetIndex" INTEGER,
  ADD COLUMN IF NOT EXISTS "weaponsPresetName" TEXT,
  ADD COLUMN IF NOT EXISTS "trackedContractObjectivesCompleted" INTEGER,
  ADD COLUMN IF NOT EXISTS "trackedContractObjectivesTotal" INTEGER,
  ADD COLUMN IF NOT EXISTS "trackedContractEndsAt" TIMESTAMPTZ(3),
  ADD COLUMN IF NOT EXISTS "lastLifeEventType" INTEGER,
  ADD COLUMN IF NOT EXISTS "lastLifeEventAt" TIMESTAMPTZ(3);

-- Replaces the check of version 2: a row of version 2 or 3 with vitals can
-- have the player name and the operator mode. Both can be NULL with vitals.

ALTER TABLE "RemoteControlProgramPlayerStatusHistory" DROP CONSTRAINT IF EXISTS "RemoteControlProgramPlayerStatusHistory_vitals_version_2_check";
ALTER TABLE "RemoteControlProgramPlayerStatusHistory" ADD CONSTRAINT "RemoteControlProgramPlayerStatusHistory_vitals_version_2_check" CHECK (
  (
    "vitalsPlayerName" IS NULL
    AND "vitalsOperatorMode" IS NULL
  )
  OR (
    "capabilityVersion" IN (2, 3)
    AND "vitalsHealthCurrent" IS NOT NULL
  )
);

-- A row of version 3 with vitals has the vitals values of version 3, a
-- different row has none.

ALTER TABLE "RemoteControlProgramPlayerStatusHistory" DROP CONSTRAINT IF EXISTS "RemoteControlProgramPlayerStatusHistory_vitals_version_3_check";
ALTER TABLE "RemoteControlProgramPlayerStatusHistory" ADD CONSTRAINT "RemoteControlProgramPlayerStatusHistory_vitals_version_3_check" CHECK (
  (
    NOT ("capabilityVersion" = 3 AND "vitalsHealthCurrent" IS NOT NULL)
    AND "vitalsIntoxicationLevel" IS NULL
    AND "vitalsAmbientRadiationRate" IS NULL
    AND "vitalsCrimeStat" IS NULL
  )
  OR (
    "capabilityVersion" = 3
    AND "vitalsHealthCurrent" IS NOT NULL
    AND "vitalsIntoxicationLevel" IS NOT NULL
    AND "vitalsAmbientRadiationRate" IS NOT NULL
    AND "vitalsCrimeStat" IS NOT NULL
  )
);

-- Replaces the vehicle check of version 2 with a branch for version 3. A
-- row of version 3 with a vehicle can have no power state, no landing gear,
-- no doors, no master mode, no shields, no hull health, no g-load and no
-- quantum drive. The values of a part are all NULL or all set. The vehicle
-- check of version 3 checks the new columns.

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
  OR (
    "capabilityVersion" = 3
    AND "vehicleName" IS NOT NULL
    AND "vehicleClassName" IS NOT NULL
    AND "vehicleSpeed" IS NOT NULL
    AND "vehicleHydrogenFuel" IS NOT NULL
    AND "vehicleBoostCapacity" IS NOT NULL
    AND "vehicleHasLightsOn" IS NOT NULL
    AND "vehicleIsLanded" IS NOT NULL
    AND ("vehiclePowerMain" IS NULL) = ("vehiclePowerThrusters" IS NULL)
    AND ("vehiclePowerMain" IS NULL) = ("vehiclePowerWeapons" IS NULL)
    AND ("vehiclePowerMain" IS NULL) = ("vehiclePowerShields" IS NULL)
    AND ("vehicleShieldsTotal" IS NULL) = ("vehicleShieldsFaces" IS NULL)
    AND ("vehicleShieldsFaces" IS NULL OR jsonb_typeof("vehicleShieldsFaces") = 'array')
    AND ("vehicleQuantumTravelState" IS NULL) = ("vehicleQuantumTravelSpool" IS NULL)
    AND ("vehicleQuantumTravelState" IS NULL) = ("vehicleQuantumTravelCalibration" IS NULL)
    AND ("vehicleQuantumTravelState" IS NOT NULL OR (
      "vehicleQuantumTravelDestinationId" IS NULL
      AND "vehicleQuantumTravelTimeToArrivalSeconds" IS NULL
      AND "vehicleQuantumTravelDistanceMeters" IS NULL
    ))
    AND ("vehicleCountermeasureDecoys" IS NULL) = ("vehicleCountermeasureNoise" IS NULL)
    AND ("vehicleQuantumTravelDestinationId" IS NULL) = ("vehicleQuantumTravelDestinationName" IS NULL)
    AND "vehicleIsDecoupled" IS NULL
    AND "vehicleMasterModeLamp" IS NULL
    AND "vehicleFlightSettingsIsCoupled" IS NULL
    AND "vehicleFlightSettingsHasGravityCompensation" IS NULL
    AND "vehicleFlightSettingsHasGSafe" IS NULL
    AND "vehicleFlightSettingsHasStickyThrottle" IS NULL
    AND "vehicleFlightSettingsHasSpeedLimiter" IS NULL
    AND "vehicleFlightSettingsHasAdvancedHud" IS NULL
    AND "vehicleFlightSettingsHasWindCompensation" IS NULL
    AND "vehicleFlightSettingsHasLightAmplification" IS NULL
  )
);

-- A row of version 3 with a vehicle has the vehicle values of version 3, a
-- different row has none. The vertical speed, the quantum fuel, the peak
-- g-load, the altitude above the sea level, VTOL, the transformation and
-- the annunciators can be NULL. The new power values are NULL like the
-- other power values, the lock state like the doors, and the spool flag
-- like the master mode.

ALTER TABLE "RemoteControlProgramPlayerStatusHistory" DROP CONSTRAINT IF EXISTS "RemoteControlProgramPlayerStatusHistory_vehicle_version_3_check";
ALTER TABLE "RemoteControlProgramPlayerStatusHistory" ADD CONSTRAINT "RemoteControlProgramPlayerStatusHistory_vehicle_version_3_check" CHECK (
  (
    NOT ("capabilityVersion" = 3 AND "vehicleName" IS NOT NULL)
    AND "vehicleType" IS NULL
    AND "vehicleVerticalSpeed" IS NULL
    AND "vehicleHeading" IS NULL
    AND "vehicleQuantumFuel" IS NULL
    AND "vehicleBoostIsEngaged" IS NULL
    AND "vehicleBoostOutput" IS NULL
    AND "vehicleBoostIsCritical" IS NULL
    AND "vehicleGLoadPeak" IS NULL
    AND "vehicleAltitudeAboveSeaLevel" IS NULL
    AND "vehicleAtmosphericDensity" IS NULL
    AND "vehiclePowerCoolers" IS NULL
    AND "vehiclePowerLifeSupport" IS NULL
    AND "vehiclePowerGravityGenerators" IS NULL
    AND "vehiclePowerSensors" IS NULL
    AND "vehicleVtol" IS NULL
    AND "vehicleTransformation" IS NULL
    AND "vehicleDoorsLockState" IS NULL
    AND "vehicleAnnunciators" IS NULL
    AND "vehicleMasterModeIsSpooled" IS NULL
    AND "vehicleFlightSettings" IS NULL
  )
  OR (
    "capabilityVersion" = 3
    AND "vehicleName" IS NOT NULL
    AND "vehicleType" IS NOT NULL
    AND "vehicleHeading" IS NOT NULL
    AND "vehicleBoostIsEngaged" IS NOT NULL
    AND "vehicleBoostOutput" IS NOT NULL
    AND "vehicleBoostIsCritical" IS NOT NULL
    AND "vehicleAtmosphericDensity" IS NOT NULL
    AND "vehicleFlightSettings" IS NOT NULL
    AND jsonb_typeof("vehicleFlightSettings") = 'object'
    AND ("vehiclePowerMain" IS NULL) = ("vehiclePowerCoolers" IS NULL)
    AND ("vehiclePowerMain" IS NULL) = ("vehiclePowerLifeSupport" IS NULL)
    AND ("vehiclePowerMain" IS NULL) = ("vehiclePowerGravityGenerators" IS NULL)
    AND ("vehiclePowerMain" IS NULL) = ("vehiclePowerSensors" IS NULL)
    AND ("vehicleDoors" IS NULL) = ("vehicleDoorsLockState" IS NULL)
    AND ("vehicleMasterMode" IS NULL) = ("vehicleMasterModeIsSpooled" IS NULL)
    AND ("vehicleAnnunciators" IS NULL OR jsonb_typeof("vehicleAnnunciators") = 'object')
  )
);

-- Replaces the weapons check of version 2 with a branch for version 3. A
-- row has all weapons values of its version, except the name of the preset,
-- or none.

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
    AND "weaponsSettingsHasFallbackConvergenceDistance" IS NULL
    AND "weaponsPresetIndex" IS NULL
    AND "weaponsPresetName" IS NULL
    AND "weaponsWeapons" IS NULL
  )
  OR (
    "capabilityVersion" IN (2, 3)
    AND "weaponsSettingsIsGimbalLocked" IS NOT NULL
    AND "weaponsSettingsHasStaggeredFire" IS NOT NULL
    AND "weaponsSettingsHasPipLag" IS NOT NULL
    AND "weaponsSettingsHasPipSingle" IS NOT NULL
    AND "weaponsSettingsHasPipFade" IS NOT NULL
    AND "weaponsSettingsHasPrecisionLines" IS NOT NULL
    AND "weaponsSettingsHasUiScale" IS NOT NULL
    AND "weaponsWeapons" IS NOT NULL
    AND jsonb_typeof("weaponsWeapons") = 'array'
    AND ("capabilityVersion" = 3) = ("weaponsSettingsHasFallbackConvergenceDistance" IS NOT NULL)
    AND ("capabilityVersion" = 3) = ("weaponsPresetIndex" IS NOT NULL)
    AND ("capabilityVersion" = 3 OR "weaponsPresetName" IS NULL)
  )
);

-- Replaces the check of the tracked contract of version 2 with a branch for
-- version 3. Version 2: all values except the objective. Version 3: the
-- title and the counts of the objectives, the other values can be NULL.

ALTER TABLE "RemoteControlProgramPlayerStatusHistory" DROP CONSTRAINT IF EXISTS "RemoteControlProgramPlayerStatusHistory_tracked_contract_check";
ALTER TABLE "RemoteControlProgramPlayerStatusHistory" ADD CONSTRAINT "RemoteControlProgramPlayerStatusHistory_tracked_contract_check" CHECK (
  (
    "trackedContractId" IS NULL
    AND "trackedContractTitle" IS NULL
    AND "trackedContractGiver" IS NULL
    AND "trackedContractObjective" IS NULL
    AND "trackedContractObjectivesCompleted" IS NULL
    AND "trackedContractObjectivesTotal" IS NULL
    AND "trackedContractEndsAt" IS NULL
  )
  OR (
    "capabilityVersion" = 2
    AND "trackedContractId" IS NOT NULL
    AND "trackedContractTitle" IS NOT NULL
    AND "trackedContractGiver" IS NOT NULL
    AND "trackedContractObjectivesCompleted" IS NULL
    AND "trackedContractObjectivesTotal" IS NULL
    AND "trackedContractEndsAt" IS NULL
  )
  OR (
    "capabilityVersion" = 3
    AND "trackedContractTitle" IS NOT NULL
    AND "trackedContractObjectivesCompleted" IS NOT NULL
    AND "trackedContractObjectivesTotal" IS NOT NULL
  )
);

-- The type and the time of the last life event are both NULL or both set.
-- Only version 3 has a last life event.

ALTER TABLE "RemoteControlProgramPlayerStatusHistory" DROP CONSTRAINT IF EXISTS "RemoteControlProgramPlayerStatusHistory_last_life_event_check";
ALTER TABLE "RemoteControlProgramPlayerStatusHistory" ADD CONSTRAINT "RemoteControlProgramPlayerStatusHistory_last_life_event_check" CHECK (
  (
    "lastLifeEventType" IS NULL
    AND "lastLifeEventAt" IS NULL
  )
  OR (
    "capabilityVersion" = 3
    AND "lastLifeEventType" IS NOT NULL
    AND "lastLifeEventAt" IS NOT NULL
  )
);
