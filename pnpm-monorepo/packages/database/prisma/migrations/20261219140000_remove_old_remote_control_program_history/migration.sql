-- The field history (RemoteControlProgramFieldHistory) and the frame blocks
-- (RemoteControlProgramFrameBlock) replace these tables and have a copy of
-- all their rows. The owner decided to delete them: a one-time exception to
-- the rule that the history is never deleted (decision 12 of
-- docs/architecture/remote-control-program/README.md).
--
-- One statement for each table: TimescaleDB cannot drop a hypertable together
-- with other objects. The chunks and the compression policies go with their
-- hypertable.
BEGIN;

-- DropTable
DROP TABLE "RemoteControlProgramGameSessionHistory";

-- DropTable
DROP TABLE "RemoteControlProgramLocationHistory";

-- DropTable
DROP TABLE "RemoteControlProgramPlayerStatusHistory";

-- DropTable
DROP TABLE "RemoteControlProgramRawFrame";

-- DropTable
DROP TABLE "RemoteControlProgramWalletBalanceHistory";

COMMIT;
