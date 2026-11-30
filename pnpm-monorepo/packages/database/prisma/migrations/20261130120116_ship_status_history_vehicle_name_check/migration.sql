-- The CHECK constraint of the vehicle columns of the ship status history
-- also checks the name of the vehicle (`vehicle.name` of ship_status
-- version 2): a row without a vehicle has no name, and a row of version 2
-- or later with a vehicle has a name. A row of version 1 with a vehicle has
-- no name, because version 1 has no name: the relay of the release before
-- version 2 writes such rows until its deploy.
--
-- NOT VALID: the constraint applies to each new row. The history is
-- immutable, thus the rows from before this migration stay as they are.
ALTER TABLE "RemoteControlProgramShipStatusHistory" DROP CONSTRAINT "RemoteControlProgramShipStatusHistory_vehicle_check";
ALTER TABLE "RemoteControlProgramShipStatusHistory" ADD CONSTRAINT "RemoteControlProgramShipStatusHistory_vehicle_check" CHECK (
  (
    "vehicleName" IS NULL
    AND "vehicleClassName" IS NULL
    AND "vehicleSpeed" IS NULL
    AND "vehicleHydrogenFuel" IS NULL
    AND "vehicleBoostCapacity" IS NULL
    AND "vehicleGLoad" IS NULL
    AND "vehicleAltitudeAboveGround" IS NULL
    AND "vehicleCountermeasureDecoys" IS NULL
    AND "vehicleCountermeasureNoise" IS NULL
    AND "vehiclePowerMain" IS NULL
    AND "vehiclePowerThrusters" IS NULL
    AND "vehiclePowerWeapons" IS NULL
    AND "vehiclePowerShields" IS NULL
    AND "vehicleHasLightsOn" IS NULL
    AND "vehicleIsDecoupled" IS NULL
    AND "vehicleMasterModeLamp" IS NULL
  )
  OR (
    ("vehicleName" IS NOT NULL OR "capabilityVersion" < 2)
    AND "vehicleClassName" IS NOT NULL
    AND "vehicleSpeed" IS NOT NULL
    AND "vehicleHydrogenFuel" IS NOT NULL
    AND "vehicleBoostCapacity" IS NOT NULL
    AND "vehicleGLoad" IS NOT NULL
    AND ("vehicleCountermeasureDecoys" IS NULL) = ("vehicleCountermeasureNoise" IS NULL)
    AND "vehiclePowerMain" IS NOT NULL
    AND "vehiclePowerThrusters" IS NOT NULL
    AND "vehiclePowerWeapons" IS NOT NULL
    AND "vehiclePowerShields" IS NOT NULL
    AND "vehicleHasLightsOn" IS NOT NULL
    AND "vehicleIsDecoupled" IS NOT NULL
    AND "vehicleMasterModeLamp" IS NOT NULL
  )
) NOT VALID;
