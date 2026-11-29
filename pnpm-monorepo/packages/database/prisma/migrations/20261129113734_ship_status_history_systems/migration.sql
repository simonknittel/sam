-- The systems of the vehicle of ship_status (version 1 before its first
-- release): the countermeasures, the power, the lights, the decoupled mode
-- and the master mode. Only new nullable columns and a new form of the CHECK
-- constraint of the vehicle columns.

-- AlterTable
ALTER TABLE "RemoteControlProgramShipStatusHistory" ADD COLUMN     "vehicleCountermeasureDecoys" INTEGER,
ADD COLUMN     "vehicleCountermeasureNoise" INTEGER,
ADD COLUMN     "vehicleHasLightsOn" BOOLEAN,
ADD COLUMN     "vehicleIsDecoupled" BOOLEAN,
ADD COLUMN     "vehicleMasterModeLamp" INTEGER,
ADD COLUMN     "vehiclePowerMain" BOOLEAN,
ADD COLUMN     "vehiclePowerShields" BOOLEAN,
ADD COLUMN     "vehiclePowerThrusters" BOOLEAN,
ADD COLUMN     "vehiclePowerWeapons" BOOLEAN;

-- A row without a vehicle has no vehicle values. A row with a vehicle has
-- all vehicle values, except the altitude (the game gives none in space) and
-- the countermeasures. The two counts of the countermeasures are both NULL
-- (the seat of the player does not control them) or both set.
--
-- NOT VALID: the constraint applies to each new row. The history is
-- immutable, thus the rows from before this migration keep their vehicle
-- without the new values.
ALTER TABLE "RemoteControlProgramShipStatusHistory" DROP CONSTRAINT "RemoteControlProgramShipStatusHistory_vehicle_check";
ALTER TABLE "RemoteControlProgramShipStatusHistory" ADD CONSTRAINT "RemoteControlProgramShipStatusHistory_vehicle_check" CHECK (
  (
    "vehicleClassName" IS NULL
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
    "vehicleClassName" IS NOT NULL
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
