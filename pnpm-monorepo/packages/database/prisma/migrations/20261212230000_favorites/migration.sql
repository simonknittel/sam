-- CreateTable
CREATE TABLE "Favorite" (
    "id" TEXT NOT NULL,
    "citizenId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "appKey" TEXT,
    "wikiPageId" TEXT,
    "eventTemplateId" TEXT,

    CONSTRAINT "Favorite_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Favorite_citizenId_idx" ON "Favorite"("citizenId");

-- CreateIndex
CREATE UNIQUE INDEX "Favorite_appKey_citizenId_key" ON "Favorite"("appKey", "citizenId");

-- CreateIndex
CREATE UNIQUE INDEX "Favorite_wikiPageId_citizenId_key" ON "Favorite"("wikiPageId", "citizenId");

-- CreateIndex
CREATE UNIQUE INDEX "Favorite_eventTemplateId_citizenId_key" ON "Favorite"("eventTemplateId", "citizenId");

-- AddForeignKey
ALTER TABLE "Favorite" ADD CONSTRAINT "Favorite_citizenId_fkey" FOREIGN KEY ("citizenId") REFERENCES "Citizen"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Favorite" ADD CONSTRAINT "Favorite_wikiPageId_fkey" FOREIGN KEY ("wikiPageId") REFERENCES "WikiPage"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Favorite" ADD CONSTRAINT "Favorite_eventTemplateId_fkey" FOREIGN KEY ("eventTemplateId") REFERENCES "EventTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Each favorite belongs to exactly one subject. A new subject kind adds its
-- column to this list in its own migration.
ALTER TABLE "Favorite" ADD CONSTRAINT "Favorite_subject_check" CHECK (
  num_nonnulls("appKey", "wikiPageId", "eventTemplateId") = 1
);

-- The app favorites and the wiki favorites move into "Favorite". The release
-- before this migration still writes the old tables, thus they stay until the
-- migration favorites_contract copies their new rows and drops them. A copy
-- keeps the citizen, the subject and "createdAt"; the migration
-- favorites_contract identifies the copies by them. An app favorite also
-- keeps its id. A wiki favorite has no id: its new id has 25 characters,
-- starts with "c" and has only lowercase letters and digits, like the ids of
-- the Prisma function cuid().
--
-- Repair after a failure: drop the table "Favorite" if it exists, then run
-- `prisma migrate resolve --rolled-back 20261212230000_favorites` and apply
-- the migration again. The old tables stay unchanged.
INSERT INTO "Favorite" ("id", "citizenId", "createdAt", "appKey")
SELECT "id", "citizenId", "createdAt", "appKey"
FROM "CitizenAppFavorite"
ON CONFLICT DO NOTHING;

INSERT INTO "Favorite" ("id", "citizenId", "createdAt", "wikiPageId")
SELECT
    'c' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
    "citizenId",
    "createdAt",
    "pageId"
FROM "WikiPageFavorite"
ON CONFLICT DO NOTHING;
