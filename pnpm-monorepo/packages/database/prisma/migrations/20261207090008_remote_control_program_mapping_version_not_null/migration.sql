-- The relay service writes the version of the mapping with each state. Only
-- the values of the private gRPC connector of protocol 3 (test builds) have
-- no mapping version. The owner decided to delete them: a one-time exception
-- to the immutable rows of the history.
DELETE FROM "RemoteControlProgramCurrentState" WHERE "mappingVersion" IS NULL;

-- The delete decompresses all rows of the compressed chunks, because the
-- column is not a segment column of the compression. 0 removes the limit of
-- TimescaleDB (100,000 rows for each transaction). Prisma runs each
-- statement in its own transaction on one connection, thus the setting
-- applies until the RESET.
SET timescaledb.max_tuples_decompressed_per_dml_transaction = 0;
DELETE FROM "RemoteControlProgramWalletBalanceHistory" WHERE "mappingVersion" IS NULL;
RESET timescaledb.max_tuples_decompressed_per_dml_transaction;

-- AlterTable
ALTER TABLE "RemoteControlProgramCurrentState" ALTER COLUMN "mappingVersion" SET NOT NULL;

-- AlterTable. TimescaleDB also checks the rows of the compressed chunks.
ALTER TABLE "RemoteControlProgramWalletBalanceHistory" ALTER COLUMN "mappingVersion" SET NOT NULL;
