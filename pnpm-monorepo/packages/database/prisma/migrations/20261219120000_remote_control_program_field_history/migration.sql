-- The history of each field of the states, the periods of the observation,
-- and all frames of the gRPC connector as compressed blocks. One transaction,
-- thus the migration can run again after a failure.
BEGIN;

-- CreateTable
CREATE TABLE "RemoteControlProgramObservationPeriod" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "runtimeId" UUID NOT NULL,
    "connectorId" TEXT NOT NULL,
    "connectorVersion" INTEGER NOT NULL,
    "mappingVersion" INTEGER NOT NULL,
    "gameEnvironment" TEXT,
    "gameBuild" TEXT,
    "startedAt" TIMESTAMPTZ(3) NOT NULL,
    "endedAt" TIMESTAMPTZ(3) NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "RemoteControlProgramObservationPeriod_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RemoteControlProgramFieldHistory" (
    "id" BIGSERIAL NOT NULL,
    "periodId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "capabilityId" TEXT NOT NULL,
    "fieldPath" TEXT NOT NULL,
    "observedAt" TIMESTAMPTZ(3) NOT NULL,
    "isPeriodStart" BOOLEAN NOT NULL,
    "numberValue" DOUBLE PRECISION,
    "textValue" TEXT,
    "booleanValue" BOOLEAN,

    CONSTRAINT "RemoteControlProgramFieldHistory_pkey" PRIMARY KEY ("id","observedAt")
);

-- CreateTable
CREATE TABLE "RemoteControlProgramFrameBlock" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "runtimeId" UUID NOT NULL,
    "connectorVersion" INTEGER NOT NULL,
    "gameEnvironment" TEXT,
    "gameBuild" TEXT,
    "gameVersion" TEXT,
    "streamId" UUID,
    "firstSequence" BIGINT,
    "frameCount" INTEGER NOT NULL,
    "startedAt" TIMESTAMPTZ(3) NOT NULL,
    "endedAt" TIMESTAMPTZ(3) NOT NULL,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL,
    "block" BYTEA NOT NULL,
    "mergedAt" TIMESTAMPTZ(3),

    CONSTRAINT "RemoteControlProgramFrameBlock_pkey" PRIMARY KEY ("id","startedAt")
);

-- CreateIndex
CREATE INDEX "RemoteControlProgramObservationPeriod_ownerId_startedAt_idx" ON "RemoteControlProgramObservationPeriod"("ownerId", "startedAt");

-- CreateIndex
CREATE INDEX "RemoteControlProgramFieldHistory_ownerId_capabilityId_field_idx" ON "RemoteControlProgramFieldHistory"("ownerId", "capabilityId", "fieldPath", "observedAt");

-- CreateIndex
CREATE INDEX "RemoteControlProgramFrameBlock_ownerId_runtimeId_startedAt_idx" ON "RemoteControlProgramFrameBlock"("ownerId", "runtimeId", "startedAt" DESC);

-- CreateIndex
CREATE INDEX "RemoteControlProgramFrameBlock_ownerId_startedAt_idx" ON "RemoteControlProgramFrameBlock"("ownerId", "startedAt" DESC);

-- A row has a maximum of one value
ALTER TABLE "RemoteControlProgramFieldHistory"
  ADD CONSTRAINT "RemoteControlProgramFieldHistory_value_check"
  CHECK (num_nonnulls("numberValue", "textValue", "booleanValue") <= 1);

-- The end of a period is not before its start
ALTER TABLE "RemoteControlProgramObservationPeriod"
  ADD CONSTRAINT "RemoteControlProgramObservationPeriod_time_check"
  CHECK ("endedAt" >= "startedAt");

-- The relay looks for the blocks that it did not merge yet each minute
CREATE INDEX "RemoteControlProgramFrameBlock_not_merged_idx"
  ON "RemoteControlProgramFrameBlock"("startedAt")
  WHERE "mergedAt" IS NULL;

-- The hypertable of the field history and its compression. The rows of one
-- owner are one segment, in the order of the fields: the rows of one field
-- are next to each other, thus they compress well, and a read of one field
-- decompresses only its rows. The policy compresses a chunk one day after
-- its time range ended.
SELECT create_hypertable(
  '"RemoteControlProgramFieldHistory"',
  by_range('observedAt', INTERVAL '7 days'),
  create_default_indexes => false
);

ALTER TABLE "RemoteControlProgramFieldHistory" SET (
  timescaledb.enable_columnstore,
  timescaledb.segmentby = '"ownerId"',
  timescaledb.orderby = '"capabilityId", "fieldPath", "observedAt"'
);

CALL add_columnstore_policy('"RemoteControlProgramFieldHistory"', after => INTERVAL '1 day');

-- The hypertable of the blocks has no compression: the blocks are compressed
SELECT create_hypertable(
  '"RemoteControlProgramFrameBlock"',
  by_range('startedAt', INTERVAL '7 days'),
  create_default_indexes => false
);

COMMIT;
