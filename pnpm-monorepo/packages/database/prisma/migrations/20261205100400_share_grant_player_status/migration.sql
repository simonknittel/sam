-- player_status replaces player_vitals and ship_status in the grants that
-- are not revoked. A revoked grant keeps its capabilities.
--
-- player_status contains the data of both capabilities, thus player_status
-- in a grant with only one of them would give more than the owner shared.
-- This revokes such a grant. The revocation has no citizen and no audit
-- event, because no person revoked the grant.
UPDATE "ShareGrant"
SET "revokedAt" = CURRENT_TIMESTAMP, "updatedAt" = CURRENT_TIMESTAMP
WHERE "revokedAt" IS NULL
  AND ('player_vitals' = ANY ("capabilityIds")) <> ('ship_status' = ANY ("capabilityIds"));

-- A grant with both capabilities gets player_status in the place of
-- player_vitals, and keeps its other capabilities
UPDATE "ShareGrant"
SET
  "capabilityIds" = array_remove(
    array_replace("capabilityIds", 'player_vitals', 'player_status'),
    'ship_status'
  ),
  "updatedAt" = CURRENT_TIMESTAMP
WHERE "revokedAt" IS NULL
  AND "capabilityIds" @> ARRAY['player_vitals', 'ship_status'];
