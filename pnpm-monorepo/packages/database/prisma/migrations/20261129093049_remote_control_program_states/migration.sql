-- The current states and the history of the states of the Remote Control
-- Program (see "History" of docs/remote-control-program/README.md). Only new
-- tables, thus the app of the previous release works with this schema. The
-- history tables are hypertables of TimescaleDB (the migration
-- add_timescaledb_extension creates the extension, also in the shadow
-- database of Prisma).

-- CreateTable
CREATE TABLE "RemoteControlProgramCurrentState" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "capabilityId" TEXT NOT NULL,
    "connectorId" TEXT NOT NULL,
    "runtimeId" UUID NOT NULL,
    "connectorVersion" INTEGER NOT NULL,
    "capabilityVersion" INTEGER NOT NULL,
    "value" JSONB NOT NULL,
    "gameEnvironment" TEXT,
    "gameBuild" TEXT,
    "observedAt" TIMESTAMPTZ(3) NOT NULL,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL,
    "historyRecordedAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "RemoteControlProgramCurrentState_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RemoteControlProgramPlayerVitalsHistory" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "runtimeId" UUID NOT NULL,
    "connectorId" TEXT NOT NULL,
    "connectorVersion" INTEGER NOT NULL,
    "capabilityVersion" INTEGER NOT NULL,
    "gameEnvironment" TEXT,
    "gameBuild" TEXT,
    "observedAt" TIMESTAMPTZ(3) NOT NULL,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL,
    "healthCurrent" DOUBLE PRECISION NOT NULL,
    "healthMaximum" DOUBLE PRECISION NOT NULL,
    "oxygenCurrent" DOUBLE PRECISION NOT NULL,
    "oxygenMaximum" DOUBLE PRECISION NOT NULL,
    "hungerCurrent" DOUBLE PRECISION NOT NULL,
    "hungerMaximum" DOUBLE PRECISION NOT NULL,
    "thirstCurrent" DOUBLE PRECISION NOT NULL,
    "thirstMaximum" DOUBLE PRECISION NOT NULL,
    "bodyTemperature" DOUBLE PRECISION NOT NULL,
    "heartRate" DOUBLE PRECISION NOT NULL,
    "gravity" DOUBLE PRECISION NOT NULL,
    "pressure" DOUBLE PRECISION NOT NULL,
    "locomotion" INTEGER NOT NULL,
    "crewRole" INTEGER NOT NULL,
    "seatName" TEXT,
    "outsideTemperature" DOUBLE PRECISION NOT NULL,
    "hasBreathableAir" BOOLEAN NOT NULL,

    CONSTRAINT "RemoteControlProgramPlayerVitalsHistory_pkey" PRIMARY KEY ("id","observedAt")
);

-- CreateTable
CREATE TABLE "RemoteControlProgramShipStatusHistory" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "runtimeId" UUID NOT NULL,
    "connectorId" TEXT NOT NULL,
    "connectorVersion" INTEGER NOT NULL,
    "capabilityVersion" INTEGER NOT NULL,
    "gameEnvironment" TEXT,
    "gameBuild" TEXT,
    "observedAt" TIMESTAMPTZ(3) NOT NULL,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL,
    "vehicleClassName" TEXT,
    "vehicleSpeed" DOUBLE PRECISION,
    "vehicleHydrogenFuel" DOUBLE PRECISION,
    "vehicleBoostCapacity" DOUBLE PRECISION,
    "vehicleGLoad" DOUBLE PRECISION,
    "vehicleAltitudeAboveGround" DOUBLE PRECISION,

    CONSTRAINT "RemoteControlProgramShipStatusHistory_pkey" PRIMARY KEY ("id","observedAt")
);

-- CreateTable
CREATE TABLE "RemoteControlProgramWalletBalanceHistory" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "runtimeId" UUID NOT NULL,
    "connectorId" TEXT NOT NULL,
    "connectorVersion" INTEGER NOT NULL,
    "capabilityVersion" INTEGER NOT NULL,
    "gameEnvironment" TEXT,
    "gameBuild" TEXT,
    "observedAt" TIMESTAMPTZ(3) NOT NULL,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL,
    "balance" BIGINT NOT NULL,

    CONSTRAINT "RemoteControlProgramWalletBalanceHistory_pkey" PRIMARY KEY ("id","observedAt")
);

-- CreateIndex
CREATE UNIQUE INDEX "RemoteControlProgramCurrentState_ownerId_capabilityId_conne_key" ON "RemoteControlProgramCurrentState"("ownerId", "capabilityId", "connectorId", "runtimeId");

-- CreateIndex
CREATE INDEX "RemoteControlProgramPlayerVitalsHistory_ownerId_observedAt_idx" ON "RemoteControlProgramPlayerVitalsHistory"("ownerId", "observedAt");

-- CreateIndex
CREATE INDEX "RemoteControlProgramShipStatusHistory_ownerId_observedAt_idx" ON "RemoteControlProgramShipStatusHistory"("ownerId", "observedAt");

-- CreateIndex
CREATE INDEX "RemoteControlProgramWalletBalanceHistory_ownerId_observedAt_idx" ON "RemoteControlProgramWalletBalanceHistory"("ownerId", "observedAt");

-- AddForeignKey
ALTER TABLE "RemoteControlProgramCurrentState" ADD CONSTRAINT "RemoteControlProgramCurrentState_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Citizen"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A row without a vehicle has no vehicle values. A row with a vehicle has
-- all vehicle values, except the altitude, which the game does not give in
-- space.
ALTER TABLE "RemoteControlProgramShipStatusHistory" ADD CONSTRAINT "RemoteControlProgramShipStatusHistory_vehicle_check" CHECK (
  (
    "vehicleClassName" IS NULL
    AND "vehicleSpeed" IS NULL
    AND "vehicleHydrogenFuel" IS NULL
    AND "vehicleBoostCapacity" IS NULL
    AND "vehicleGLoad" IS NULL
    AND "vehicleAltitudeAboveGround" IS NULL
  )
  OR (
    "vehicleClassName" IS NOT NULL
    AND "vehicleSpeed" IS NOT NULL
    AND "vehicleHydrogenFuel" IS NOT NULL
    AND "vehicleBoostCapacity" IS NOT NULL
    AND "vehicleGLoad" IS NOT NULL
  )
);

-- The hypertables. The partition column is the time of the observation. One
-- chunk holds 7 days. No default index on the time: Prisma does not know
-- it, and the indexes of the schema serve the reads. The tables are empty,
-- thus the calls move no data.
SELECT create_hypertable(
  '"RemoteControlProgramPlayerVitalsHistory"',
  by_range('observedAt', INTERVAL '7 days'),
  create_default_indexes => false
);
SELECT create_hypertable(
  '"RemoteControlProgramShipStatusHistory"',
  by_range('observedAt', INTERVAL '7 days'),
  create_default_indexes => false
);
SELECT create_hypertable(
  '"RemoteControlProgramWalletBalanceHistory"',
  by_range('observedAt', INTERVAL '7 days'),
  create_default_indexes => false
);

-- The compression (the columnstore of TimescaleDB): one segment for each
-- owner, thus a read of the history of one owner decompresses only the rows
-- of the owner. The policy compresses each chunk whose time range ended more
-- than 7 days ago. The values of a state change slowly, thus the compression
-- keeps repeated values small.
ALTER TABLE "RemoteControlProgramPlayerVitalsHistory" SET (
  timescaledb.enable_columnstore,
  timescaledb.segmentby = '"ownerId"',
  timescaledb.orderby = '"observedAt" DESC'
);
ALTER TABLE "RemoteControlProgramShipStatusHistory" SET (
  timescaledb.enable_columnstore,
  timescaledb.segmentby = '"ownerId"',
  timescaledb.orderby = '"observedAt" DESC'
);
ALTER TABLE "RemoteControlProgramWalletBalanceHistory" SET (
  timescaledb.enable_columnstore,
  timescaledb.segmentby = '"ownerId"',
  timescaledb.orderby = '"observedAt" DESC'
);

CALL add_columnstore_policy('"RemoteControlProgramPlayerVitalsHistory"', after => INTERVAL '7 days');
CALL add_columnstore_policy('"RemoteControlProgramShipStatusHistory"', after => INTERVAL '7 days');
CALL add_columnstore_policy('"RemoteControlProgramWalletBalanceHistory"', after => INTERVAL '7 days');
