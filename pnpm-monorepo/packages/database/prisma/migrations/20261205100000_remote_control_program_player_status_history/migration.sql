-- The history of player_status: the vitals of the player and the vehicle in
-- one state

-- CreateTable
CREATE TABLE "RemoteControlProgramPlayerStatusHistory" (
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
    "vitalsHealthCurrent" DOUBLE PRECISION,
    "vitalsHealthMaximum" DOUBLE PRECISION,
    "vitalsOxygenCurrent" DOUBLE PRECISION,
    "vitalsOxygenMaximum" DOUBLE PRECISION,
    "vitalsHungerCurrent" DOUBLE PRECISION,
    "vitalsHungerMaximum" DOUBLE PRECISION,
    "vitalsThirstCurrent" DOUBLE PRECISION,
    "vitalsThirstMaximum" DOUBLE PRECISION,
    "vitalsBodyTemperature" DOUBLE PRECISION,
    "vitalsHeartRate" DOUBLE PRECISION,
    "vitalsGravity" DOUBLE PRECISION,
    "vitalsPressure" DOUBLE PRECISION,
    "vitalsLocomotion" INTEGER,
    "vitalsCrewRole" INTEGER,
    "vitalsSeatName" TEXT,
    "vitalsOutsideTemperature" DOUBLE PRECISION,
    "vitalsHasBreathableAir" BOOLEAN,
    "vehicleName" TEXT,
    "vehicleClassName" TEXT,
    "vehicleSpeed" DOUBLE PRECISION,
    "vehicleHydrogenFuel" DOUBLE PRECISION,
    "vehicleBoostCapacity" DOUBLE PRECISION,
    "vehicleGLoad" DOUBLE PRECISION,
    "vehicleAltitudeAboveGround" DOUBLE PRECISION,
    "vehicleCountermeasureDecoys" INTEGER,
    "vehicleCountermeasureNoise" INTEGER,
    "vehiclePowerMain" BOOLEAN,
    "vehiclePowerThrusters" BOOLEAN,
    "vehiclePowerWeapons" BOOLEAN,
    "vehiclePowerShields" BOOLEAN,
    "vehicleHasLightsOn" BOOLEAN,
    "vehicleIsDecoupled" BOOLEAN,
    "vehicleMasterModeLamp" INTEGER,

    CONSTRAINT "RemoteControlProgramPlayerStatusHistory_pkey" PRIMARY KEY ("id","observedAt")
);

-- CreateIndex
CREATE INDEX "RemoteControlProgramPlayerStatusHistory_ownerId_observedAt_idx" ON "RemoteControlProgramPlayerStatusHistory"("ownerId", "observedAt");

-- A row without vitals has no vitals values. A row with vitals has all
-- vitals values, except the seat, which the player does not always have.
ALTER TABLE "RemoteControlProgramPlayerStatusHistory" ADD CONSTRAINT "RemoteControlProgramPlayerStatusHistory_vitals_check" CHECK (
  (
    "vitalsHealthCurrent" IS NULL
    AND "vitalsHealthMaximum" IS NULL
    AND "vitalsOxygenCurrent" IS NULL
    AND "vitalsOxygenMaximum" IS NULL
    AND "vitalsHungerCurrent" IS NULL
    AND "vitalsHungerMaximum" IS NULL
    AND "vitalsThirstCurrent" IS NULL
    AND "vitalsThirstMaximum" IS NULL
    AND "vitalsBodyTemperature" IS NULL
    AND "vitalsHeartRate" IS NULL
    AND "vitalsGravity" IS NULL
    AND "vitalsPressure" IS NULL
    AND "vitalsLocomotion" IS NULL
    AND "vitalsCrewRole" IS NULL
    AND "vitalsSeatName" IS NULL
    AND "vitalsOutsideTemperature" IS NULL
    AND "vitalsHasBreathableAir" IS NULL
  )
  OR (
    "vitalsHealthCurrent" IS NOT NULL
    AND "vitalsHealthMaximum" IS NOT NULL
    AND "vitalsOxygenCurrent" IS NOT NULL
    AND "vitalsOxygenMaximum" IS NOT NULL
    AND "vitalsHungerCurrent" IS NOT NULL
    AND "vitalsHungerMaximum" IS NOT NULL
    AND "vitalsThirstCurrent" IS NOT NULL
    AND "vitalsThirstMaximum" IS NOT NULL
    AND "vitalsBodyTemperature" IS NOT NULL
    AND "vitalsHeartRate" IS NOT NULL
    AND "vitalsGravity" IS NOT NULL
    AND "vitalsPressure" IS NOT NULL
    AND "vitalsLocomotion" IS NOT NULL
    AND "vitalsCrewRole" IS NOT NULL
    AND "vitalsOutsideTemperature" IS NOT NULL
    AND "vitalsHasBreathableAir" IS NOT NULL
  )
);

-- A row without a vehicle has no vehicle values. A row with a vehicle has
-- all vehicle values, except the altitude (the game gives none in space) and
-- the countermeasures. The two counts of the countermeasures are both NULL
-- (the seat of the player does not control them) or both set.
ALTER TABLE "RemoteControlProgramPlayerStatusHistory" ADD CONSTRAINT "RemoteControlProgramPlayerStatusHistory_vehicle_check" CHECK (
  (
    "vehicleName" IS NULL
    AND "vehicleClassName" IS NULL
    AND "vehicleSpeed" IS NULL
    AND "vehicleHydrogenFuel" IS NULL
    AND "vehicleBoostCapacity" IS NULL
    AND "vehicleGLoad" IS NULL
    AND "vehicleAltitudeAboveGround" IS NULL
    AND "vehicleCountermeasureDecoys" IS NULL
    AND "vehicleCountermeasureNoise" IS NULL
    AND "vehiclePowerMain" IS NULL
    AND "vehiclePowerThrusters" IS NULL
    AND "vehiclePowerWeapons" IS NULL
    AND "vehiclePowerShields" IS NULL
    AND "vehicleHasLightsOn" IS NULL
    AND "vehicleIsDecoupled" IS NULL
    AND "vehicleMasterModeLamp" IS NULL
  )
  OR (
    "vehicleName" IS NOT NULL
    AND "vehicleClassName" IS NOT NULL
    AND "vehicleSpeed" IS NOT NULL
    AND "vehicleHydrogenFuel" IS NOT NULL
    AND "vehicleBoostCapacity" IS NOT NULL
    AND "vehicleGLoad" IS NOT NULL
    AND ("vehicleCountermeasureDecoys" IS NULL) = ("vehicleCountermeasureNoise" IS NULL)
    AND "vehiclePowerMain" IS NOT NULL
    AND "vehiclePowerThrusters" IS NOT NULL
    AND "vehiclePowerWeapons" IS NOT NULL
    AND "vehiclePowerShields" IS NOT NULL
    AND "vehicleHasLightsOn" IS NOT NULL
    AND "vehicleIsDecoupled" IS NOT NULL
    AND "vehicleMasterModeLamp" IS NOT NULL
  )
);

-- The hypertable and its compression, like the history tables of the
-- migration remote_control_program_states: chunks of 7 days, no default
-- index on the time, one segment for each owner, and the compression of each
-- chunk whose time range ended more than 7 days ago. The table is empty,
-- thus the call moves no data.
SELECT create_hypertable(
  '"RemoteControlProgramPlayerStatusHistory"',
  by_range('observedAt', INTERVAL '7 days'),
  create_default_indexes => false
);

ALTER TABLE "RemoteControlProgramPlayerStatusHistory" SET (
  timescaledb.enable_columnstore,
  timescaledb.segmentby = '"ownerId"',
  timescaledb.orderby = '"observedAt" DESC'
);

CALL add_columnstore_policy('"RemoteControlProgramPlayerStatusHistory"', after => INTERVAL '7 days');
