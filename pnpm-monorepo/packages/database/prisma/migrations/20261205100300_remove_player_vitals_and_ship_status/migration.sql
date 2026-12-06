-- player_status replaces player_vitals and ship_status. The owner decided to
-- delete their current states and their history: a one-time exception to the
-- rule that the history is never deleted (decision 12 of
-- docs/remote-control-program/README.md).
DELETE FROM "RemoteControlProgramCurrentState"
WHERE "capabilityId" IN ('player_vitals', 'ship_status');

-- DropTable
DROP TABLE "RemoteControlProgramPlayerVitalsHistory";

-- DropTable
DROP TABLE "RemoteControlProgramShipStatusHistory";
