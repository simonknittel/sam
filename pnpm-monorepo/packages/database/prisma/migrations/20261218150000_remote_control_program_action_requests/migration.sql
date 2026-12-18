-- The action log of the Remote Control Program (issue #2292): one row for
-- each action request with its result. The migration can run again: each
-- statement skips or replaces what exists.

-- CreateTable
CREATE TABLE IF NOT EXISTS "RemoteControlProgramActionRequest" (
    "id" TEXT NOT NULL,
    "requestId" UUID NOT NULL,
    "ownerId" TEXT NOT NULL,
    "requesterId" TEXT,
    "requesterKind" TEXT NOT NULL,
    "runtimeId" UUID,
    "capabilityId" TEXT NOT NULL,
    "capabilityVersion" INTEGER NOT NULL,
    "actionName" TEXT NOT NULL,
    "holdMilliseconds" INTEGER,
    "requestedAt" TIMESTAMPTZ(3) NOT NULL,
    "completedAt" TIMESTAMPTZ(3) NOT NULL,
    "result" TEXT NOT NULL,
    "reason" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RemoteControlProgramActionRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "RemoteControlProgramActionRequest_requestId_key" ON "RemoteControlProgramActionRequest"("requestId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "RemoteControlProgramActionRequest_ownerId_requestedAt_idx" ON "RemoteControlProgramActionRequest"("ownerId", "requestedAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "RemoteControlProgramActionRequest_requesterId_ownerId_reque_idx" ON "RemoteControlProgramActionRequest"("requesterId", "ownerId", "requestedAt");

-- AddForeignKey
ALTER TABLE "RemoteControlProgramActionRequest" DROP CONSTRAINT IF EXISTS "RemoteControlProgramActionRequest_ownerId_fkey";
ALTER TABLE "RemoteControlProgramActionRequest" ADD CONSTRAINT "RemoteControlProgramActionRequest_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "Citizen"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RemoteControlProgramActionRequest" DROP CONSTRAINT IF EXISTS "RemoteControlProgramActionRequest_requesterId_fkey";
ALTER TABLE "RemoteControlProgramActionRequest" ADD CONSTRAINT "RemoteControlProgramActionRequest_requesterId_fkey" FOREIGN KEY ("requesterId") REFERENCES "Citizen"("id") ON DELETE SET NULL ON UPDATE CASCADE;
