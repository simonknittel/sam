-- Meilisearch finds the wiki pages (see docs/architecture/search.md). Only the
-- index used the column "tagsText". The job of the search index still reads
-- "searchText".
DROP INDEX IF EXISTS "WikiPage_fts_idx";

ALTER TABLE "WikiPage" DROP COLUMN IF EXISTS "tagsText";
