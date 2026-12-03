-- CreateTable
CREATE TABLE "GamePatch" (
    "id" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "name" TEXT,
    "releasedAt" TIMESTAMPTZ(3) NOT NULL,
    "isWipe" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    "updatedById" TEXT,

    CONSTRAINT "GamePatch_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GamePatch_version_key" ON "GamePatch"("version");

-- AddForeignKey
ALTER TABLE "GamePatch" ADD CONSTRAINT "GamePatch_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "Citizen"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GamePatch" ADD CONSTRAINT "GamePatch_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "Citizen"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- The patches for the annotations of the dashboard, without the citizens who
-- wrote them. The reader role gets SELECT through the default privileges (see
-- `prisma/statistics-reader-role.sql`).
CREATE VIEW statistics.game_patches AS
SELECT
    "releasedAt" AS released_at,
    "version",
    "name",
    "isWipe" AS is_wipe
FROM "GamePatch";
