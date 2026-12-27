-- CreateTable
CREATE TABLE "AnnouncedChangelogEntry" (
    "id" TEXT NOT NULL,
    "changelogEntryKey" TEXT NOT NULL,
    "announcedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AnnouncedChangelogEntry_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AnnouncedChangelogEntry_changelogEntryKey_key" ON "AnnouncedChangelogEntry"("changelogEntryKey");
