-- The raw frames of the gRPC connector, from which the relay derives the
-- states

-- CreateTable
CREATE TABLE "RemoteControlProgramRawFrame" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "runtimeId" UUID NOT NULL,
    "connectorVersion" INTEGER NOT NULL,
    "gameEnvironment" TEXT,
    "gameBuild" TEXT,
    "gameVersion" TEXT,
    "observedAt" TIMESTAMPTZ(3) NOT NULL,
    "receivedAt" TIMESTAMPTZ(3) NOT NULL,
    "bytes" BYTEA NOT NULL,

    CONSTRAINT "RemoteControlProgramRawFrame_pkey" PRIMARY KEY ("id","observedAt")
);

-- CreateIndex
CREATE INDEX "RemoteControlProgramRawFrame_ownerId_runtimeId_observedAt_idx" ON "RemoteControlProgramRawFrame"("ownerId", "runtimeId", "observedAt");

-- The hypertable and its compression, like the history tables of the
-- migration remote_control_program_states, but with chunks of 1 day: the
-- relay keeps up to one frame each second for each runtime, thus up to 30
-- times more rows than one history row each 30 seconds. The table is empty,
-- thus the call moves no data.
SELECT create_hypertable(
  '"RemoteControlProgramRawFrame"',
  by_range('observedAt', INTERVAL '1 day'),
  create_default_indexes => false
);

ALTER TABLE "RemoteControlProgramRawFrame" SET (
  timescaledb.enable_columnstore,
  timescaledb.segmentby = '"ownerId"',
  timescaledb.orderby = '"observedAt" DESC'
);

CALL add_columnstore_policy('"RemoteControlProgramRawFrame"', after => INTERVAL '7 days');
