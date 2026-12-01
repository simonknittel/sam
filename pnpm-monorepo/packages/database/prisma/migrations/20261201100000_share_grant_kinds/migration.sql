-- The live grants and the history grants (decision 30 of
-- docs/remote-control-program/README.md) start without grants: this revokes
-- all grants. The revocation has no citizen and no audit event, because no
-- person revoked the grants.
UPDATE "ShareGrant"
SET "revokedAt" = CURRENT_TIMESTAMP, "updatedAt" = CURRENT_TIMESTAMP
WHERE "revokedAt" IS NULL;

-- The one operation of a grant tells its kind: "read" for a live grant,
-- "read_history" for a history grant
ALTER TABLE "ShareGrant" ADD CONSTRAINT "ShareGrant_operation_check"
CHECK (cardinality("operations") = 1);

-- A history grant is valid until the owner revokes it
ALTER TABLE "ShareGrant" ADD CONSTRAINT "ShareGrant_history_end_check"
CHECK (NOT ('read_history' = ANY ("operations")) OR "endsAt" IS NULL);
