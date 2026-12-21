-- Apply after the releases of the app and the relay service without the field
-- (see "Database migrations" of docs/development/releasing.md).

-- AlterTable
ALTER TABLE "RemoteControlProgramCurrentState" DROP COLUMN "historyRecordedAt";
