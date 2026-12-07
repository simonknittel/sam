-- No code reads the protocol version of a runtime, and the relay service no
-- longer writes it. The relay service of the previous release still writes
-- it, thus the column stays until a later migration drops it after the
-- deployment.

-- AlterTable
ALTER TABLE "RemoteControlProgramRuntime" ALTER COLUMN "protocolVersion" DROP NOT NULL;
