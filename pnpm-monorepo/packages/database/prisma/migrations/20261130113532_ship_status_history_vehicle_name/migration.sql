-- The name of the vehicle of ship_status version 2 (`vehicle.name`): the
-- vehicle entity with its entity id of the game. Only a new nullable column
-- without a default, thus the compressed chunks of the hypertable stay as
-- they are. The rows of version 1 have no name, thus the CHECK constraint of
-- the vehicle columns does not check the column.

-- AlterTable
ALTER TABLE "RemoteControlProgramShipStatusHistory" ADD COLUMN     "vehicleName" TEXT;
