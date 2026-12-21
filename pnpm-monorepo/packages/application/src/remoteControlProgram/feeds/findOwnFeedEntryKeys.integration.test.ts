import { beforeEach, expect, test } from "vitest";
import {
  createTestApplicationContext,
  TEST_NOW,
} from "../../../test/applicationContext.js";
import { truncateAllTables } from "../../../test/database.js";
import {
  createCitizenActor,
  DAY_MILLISECONDS,
} from "../../../test/remoteControlProgram.js";
import { ForbiddenError } from "../../errors.js";
import { RemoteControlProgramErrorMessage } from "../access/remoteControlProgramErrors.js";
import { findOwnFeedEntryKeys } from "./findOwnFeedEntryKeys.js";

const PERMISSIONS = ["remoteControlProgram;use"];

beforeEach(async () => {
  await truncateAllTables();
});

// The test of the relay service covers the keys in the time window (`relayServer.integration.test.ts`)
test("refuses the keys while the program is off", async () => {
  const owner = await createCitizenActor("owner", PERMISSIONS);

  await expect(
    findOwnFeedEntryKeys(
      createTestApplicationContext({
        isRemoteControlProgramTurnedOff: async () => true,
      }).context,
      owner,
      { start: new Date(TEST_NOW.getTime() - DAY_MILLISECONDS), end: TEST_NOW },
    ),
  ).rejects.toThrow(
    new ForbiddenError(RemoteControlProgramErrorMessage.ProgramTurnedOff),
  );
});
