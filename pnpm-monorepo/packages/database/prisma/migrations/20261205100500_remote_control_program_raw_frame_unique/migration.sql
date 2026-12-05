-- The relay stores the newest frame of each accepted frame batch. A resend
-- of a batch has the same time of the observation, thus the unique index
-- skips the duplicate frame. A unique index of a hypertable must contain
-- the partition column (observedAt). The unique index replaces the plain
-- index on the same columns.

-- DropIndex
DROP INDEX "RemoteControlProgramRawFrame_ownerId_runtimeId_observedAt_idx";

-- CreateIndex
CREATE UNIQUE INDEX "RemoteControlProgramRawFrame_ownerId_runtimeId_observedAt_key" ON "RemoteControlProgramRawFrame"("ownerId", "runtimeId", "observedAt");
