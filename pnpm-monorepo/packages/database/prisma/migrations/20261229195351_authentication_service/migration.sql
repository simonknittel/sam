-- The records of the authentication service, the client of an audit event, and
-- the end of the stored Discord tokens. The migration only adds and empties:
-- the previous release does not read the new objects, and reads no Discord
-- token.
--
-- Each statement can run again after a failure
-- (see docs/development/changing-database-schema.md).

-- CreateEnum
DO $$ BEGIN
  CREATE TYPE "OAuthProviderRecordKind" AS ENUM ('AuthorizationCode', 'Interaction', 'RefreshToken', 'Session');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- CreateTable
CREATE TABLE IF NOT EXISTS "OAuthProviderRecord" (
    "idHash" TEXT NOT NULL,
    "kind" "OAuthProviderRecordKind" NOT NULL,
    "payload" JSONB NOT NULL,
    "uid" TEXT,
    "grantId" TEXT,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMPTZ(3) NOT NULL,
    "consumedAt" TIMESTAMPTZ(3),
    "consumedAgainAt" TIMESTAMPTZ(3),

    CONSTRAINT "OAuthProviderRecord_pkey" PRIMARY KEY ("idHash"),
    CONSTRAINT "OAuthProviderRecord_grantId_fkey" FOREIGN KEY ("grantId") REFERENCES "OAuthGrant"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "OAuthProviderRecord_grantId_kind_idx" ON "OAuthProviderRecord"("grantId", "kind");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "OAuthProviderRecord_uid_idx" ON "OAuthProviderRecord"("uid");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "OAuthProviderRecord_expiresAt_idx" ON "OAuthProviderRecord"("expiresAt");

-- AlterTable
ALTER TABLE "AuditEvent" ADD COLUMN IF NOT EXISTS "oauthGrantId" TEXT
  CONSTRAINT "AuditEvent_oauthGrantId_fkey" REFERENCES "OAuthGrant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "AuditEvent_oauthGrantId_createdAt_id_idx" ON "AuditEvent"("oauthGrantId", "createdAt", "id") WHERE ("oauthGrantId" IS NOT NULL);

-- The login stores no Discord token. A login on the previous release can still
-- write one until the new release runs. The migration that drops the columns
-- removes it.
UPDATE "Account"
SET
  "refresh_token" = NULL,
  "access_token" = NULL,
  "expires_at" = NULL,
  "token_type" = NULL,
  "scope" = NULL,
  "id_token" = NULL,
  "session_state" = NULL;
