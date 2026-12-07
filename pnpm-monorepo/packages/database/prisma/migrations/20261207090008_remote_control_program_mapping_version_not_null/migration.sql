-- The relay service writes the version of the mapping with each state. Only
-- the values of the private gRPC connector of protocol 3 (test builds) have
-- no mapping version. The owner decided to delete them: a one-time exception
-- to the immutable rows of the history.
DELETE FROM "RemoteControlProgramCurrentState" WHERE "mappingVersion" IS NULL;

-- TimescaleDB decompresses all rows of the compressed chunks for this delete,
-- and refuses it above timescaledb.max_tuples_decompressed_per_dml_transaction
-- (default 100,000 rows). 0 removes the limit. Prisma 7 runs each statement
-- of this file in its own transaction on one connection, thus SET LOCAL has
-- no effect, and the session setting applies until the RESET.
SET timescaledb.max_tuples_decompressed_per_dml_transaction = 0;
DELETE FROM "RemoteControlProgramWalletBalanceHistory" WHERE "mappingVersion" IS NULL;
RESET timescaledb.max_tuples_decompressed_per_dml_transaction;

-- AlterTable
ALTER TABLE "RemoteControlProgramCurrentState" ALTER COLUMN "mappingVersion" SET NOT NULL;

-- AlterTable. TimescaleDB also checks the rows of the compressed chunks.
ALTER TABLE "RemoteControlProgramWalletBalanceHistory" ALTER COLUMN "mappingVersion" SET NOT NULL;
