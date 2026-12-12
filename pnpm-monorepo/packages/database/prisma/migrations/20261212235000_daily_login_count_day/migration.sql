-- The order lets the migration run again after a failure of the second
-- statement. The view statistics.daily_login_counts follows the rename and
-- keeps its column `day` (see docs/changing-database-schema.md).
ALTER INDEX IF EXISTS "DailyLoginCount_date_key" RENAME TO "DailyLoginCount_day_key";
ALTER TABLE "DailyLoginCount" RENAME COLUMN "date" TO "day";
