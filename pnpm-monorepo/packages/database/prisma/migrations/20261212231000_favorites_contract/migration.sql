-- The release before `Favorite` writes the favorites to the old tables until
-- the release that reads `Favorite` goes live. The migration `favorites`
-- copied the favorites that existed when it ran. This migration carries over
-- what the old release changed after the start of the migration `favorites`,
-- then it drops the old tables:
--
-- - It deletes each copy of the migration `favorites` whose old row is gone:
--   the old release removed that favorite. A copy has the citizen, the
--   subject and "createdAt" of its old row (see the migration `favorites`),
--   thus its "createdAt" is before the end of that migration. Each row of
--   the new release is younger.
-- - It copies each old row that is not older than the start of the migration
--   `favorites`: the old release saved that favorite.
--
-- A favorite that the new release removed stays removed, except one that the
-- old release saved after the start of the migration `favorites`: no record
-- of the release time exists, thus such a row looks like a new favorite of
-- the old release.
--
-- One block is one transaction. Thus a failure undoes all of it, and the
-- migration can run again.
DO $$
DECLARE
  expand_started_at timestamptz;
  expand_finished_at timestamptz;
BEGIN
  -- The shadow database of `prisma migrate dev` has no favorites and no
  -- table `_prisma_migrations`. Without the times, the statements change
  -- nothing.
  IF to_regclass('"_prisma_migrations"') IS NOT NULL THEN
    SELECT "started_at", "finished_at"
    INTO expand_started_at, expand_finished_at
    FROM "_prisma_migrations"
    WHERE "migration_name" = '20261212230000_favorites'
      AND "finished_at" IS NOT NULL
      AND "rolled_back_at" IS NULL;
  END IF;

  DELETE FROM "Favorite" AS favorite
  WHERE favorite."createdAt" < expand_finished_at
    AND favorite."appKey" IS NOT NULL
    AND NOT EXISTS (
      SELECT FROM "CitizenAppFavorite" AS old_favorite
      WHERE old_favorite."citizenId" = favorite."citizenId"
        AND old_favorite."appKey" = favorite."appKey"
    );

  DELETE FROM "Favorite" AS favorite
  WHERE favorite."createdAt" < expand_finished_at
    AND favorite."wikiPageId" IS NOT NULL
    AND NOT EXISTS (
      SELECT FROM "WikiPageFavorite" AS old_favorite
      WHERE old_favorite."citizenId" = favorite."citizenId"
        AND old_favorite."pageId" = favorite."wikiPageId"
    );

  INSERT INTO "Favorite" ("id", "citizenId", "createdAt", "appKey")
  SELECT "id", "citizenId", "createdAt", "appKey"
  FROM "CitizenAppFavorite"
  WHERE "createdAt" >= expand_started_at
  ON CONFLICT DO NOTHING;

  INSERT INTO "Favorite" ("id", "citizenId", "createdAt", "wikiPageId")
  SELECT
    'c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "citizenId",
    "createdAt",
    "pageId"
  FROM "WikiPageFavorite"
  WHERE "createdAt" >= expand_started_at
  ON CONFLICT DO NOTHING;

  DROP TABLE "CitizenAppFavorite";
  DROP TABLE "WikiPageFavorite";
END $$;
