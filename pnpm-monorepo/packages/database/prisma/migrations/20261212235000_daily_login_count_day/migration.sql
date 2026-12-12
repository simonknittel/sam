-- The order lets the migration run again after a failure of the second
-- statement. After a failure of the third statement, run only the third
-- statement and mark the migration as applied
-- (`prisma migrate resolve --applied 20261212235000_daily_login_count_day`).
ALTER INDEX IF EXISTS "DailyLoginCount_date_key" RENAME TO "DailyLoginCount_day_key";
ALTER TABLE "DailyLoginCount" RENAME COLUMN "date" TO "day";

-- The view follows the rename also without this statement. The statement
-- gives the repository a current text of the view. The columns of the view
-- stay the same, thus the view keeps its grants.
CREATE OR REPLACE VIEW statistics.daily_login_counts AS
SELECT
    "day",
    "count" AS login_count
FROM "DailyLoginCount"
WHERE "day" BETWEEN DATE '2025-12-02' AND (now() AT TIME ZONE 'Europe/Berlin')::date - 1;
