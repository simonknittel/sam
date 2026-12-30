-- The end of the OAuth login of the app for the old versions of the desktop
-- companion, and of the columns for the Discord tokens, which are always NULL.
--
-- Apply after the releases of the app, the API service, the authentication
-- service, the relay service and the Lambda functions without the models (see
-- "Database migrations" of docs/development/releasing.md).
--
-- The grants of the old login need no statement: without a record of the
-- authentication service, the nightly cleanup deletes them
-- (`purgeExpiredOAuthRecords()` of the application package).
--
-- Each statement can run again after a failure.

-- DropTable
DROP TABLE IF EXISTS "OAuthAuthorizationCode";

-- DropTable
DROP TABLE IF EXISTS "OAuthClientMetadata";

-- DropTable
DROP TABLE IF EXISTS "OAuthRefreshToken";

-- AlterTable
ALTER TABLE "Account"
  DROP COLUMN IF EXISTS "access_token",
  DROP COLUMN IF EXISTS "expires_at",
  DROP COLUMN IF EXISTS "id_token",
  DROP COLUMN IF EXISTS "refresh_token",
  DROP COLUMN IF EXISTS "scope",
  DROP COLUMN IF EXISTS "session_state",
  DROP COLUMN IF EXISTS "token_type";
