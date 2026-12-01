-- AlterTable
ALTER TABLE "RemoteControlProgramRuntime" ADD COLUMN     "oauthGrantId" TEXT;

-- CreateIndex
CREATE INDEX "RemoteControlProgramRuntime_oauthGrantId_idx" ON "RemoteControlProgramRuntime"("oauthGrantId");

-- AddForeignKey
ALTER TABLE "RemoteControlProgramRuntime" ADD CONSTRAINT "RemoteControlProgramRuntime_oauthGrantId_fkey" FOREIGN KEY ("oauthGrantId") REFERENCES "OAuthGrant"("id") ON DELETE SET NULL ON UPDATE CASCADE;
