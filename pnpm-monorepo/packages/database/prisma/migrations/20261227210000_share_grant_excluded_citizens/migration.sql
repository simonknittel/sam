-- CreateTable
CREATE TABLE "ShareGrantExcludedCitizen" (
    "id" TEXT NOT NULL,
    "grantId" TEXT NOT NULL,
    "citizenId" TEXT NOT NULL,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ShareGrantExcludedCitizen_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ShareGrantExcludedCitizen_citizenId_idx" ON "ShareGrantExcludedCitizen"("citizenId");

-- CreateIndex
CREATE UNIQUE INDEX "ShareGrantExcludedCitizen_grantId_citizenId_key" ON "ShareGrantExcludedCitizen"("grantId", "citizenId");

-- AddForeignKey
ALTER TABLE "ShareGrantExcludedCitizen" ADD CONSTRAINT "ShareGrantExcludedCitizen_grantId_fkey" FOREIGN KEY ("grantId") REFERENCES "ShareGrant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ShareGrantExcludedCitizen" ADD CONSTRAINT "ShareGrantExcludedCitizen_citizenId_fkey" FOREIGN KEY ("citizenId") REFERENCES "Citizen"("id") ON DELETE CASCADE ON UPDATE CASCADE;
