-- The version of the mapping that derived a state from the frames of the
-- gRPC connector. Only new nullable columns without a default, thus the
-- compressed chunks of the hypertable stay as they are.

-- AlterTable
ALTER TABLE "RemoteControlProgramCurrentState" ADD COLUMN     "mappingVersion" INTEGER;

-- AlterTable
ALTER TABLE "RemoteControlProgramWalletBalanceHistory" ADD COLUMN     "mappingVersion" INTEGER;
