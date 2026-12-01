-- AlterTable
ALTER TABLE "ShareGrant" ADD COLUMN     "granteeEventId" TEXT;

-- CreateIndex
CREATE INDEX "ShareGrant_granteeEventId_idx" ON "ShareGrant"("granteeEventId");

-- AddForeignKey
ALTER TABLE "ShareGrant" ADD CONSTRAINT "ShareGrant_granteeEventId_fkey" FOREIGN KEY ("granteeEventId") REFERENCES "Event"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- A grant to a citizen or to the participants of an event cannot lose its
-- grantee and give access to somebody else: the deletion of the citizen or
-- of the event deletes the grant (ON DELETE CASCADE).
ALTER TABLE "ShareGrant" DROP CONSTRAINT "ShareGrant_grantee_check";

ALTER TABLE "ShareGrant" ADD CONSTRAINT "ShareGrant_grantee_check" CHECK (
  ("granteeKind" = 'citizen') = ("granteeCitizenId" IS NOT NULL)
  AND ("granteeKind" = 'event_participants') = ("granteeEventId" IS NOT NULL)
);
