-- The Game Telemetry Inspector reads the newest raw frame of an owner every
-- few seconds. Without this index, the read sorts all frames of the owner in
-- the newest chunk (up to 86,400 rows each day for each runtime). TimescaleDB
-- also creates the index on the compressed chunks.

-- CreateIndex
CREATE INDEX "RemoteControlProgramRawFrame_ownerId_observedAt_idx" ON "RemoteControlProgramRawFrame"("ownerId", "observedAt" DESC);
