import {
  getCitizenChannelName,
  getRemoteControlProgramChannelName,
} from "@sam-monorepo/domain";
import { expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
} from "../../test/applicationContext.js";
import { ForbiddenError } from "../errors.js";
import { authorizeRealtimeChannel } from "./authorizeRealtimeChannel.js";
import { NotificationErrorMessage } from "./notificationErrors.js";

const CITIZEN = { id: "citizen-1", handle: "citizen" };
const OTHER_CITIZEN_ID = "citizen-2";

const FORBIDDEN = new ForbiddenError(
  NotificationErrorMessage.RealtimeChannelForbidden,
);

const createUser = (
  permissionStrings: readonly string[],
  assumedByAdminId: string | null = null,
) =>
  createTestActor({
    userId: "user-1",
    citizen: CITIZEN,
    permissionStrings,
    assumedByAdminId,
  });

const ADMIN = createTestActor({
  userId: "admin-user",
  citizen: CITIZEN,
  adminMode: true,
});

test("opens the Remote Control Program channel only to the own citizen with the permission or in admin mode, and not to an admin who assumes the citizen", async () => {
  const { context } = createTestApplicationContext();
  const user = createUser(["remoteControlProgram;use"]);
  const assumedUser = createUser(["remoteControlProgram;use"], "admin-user");
  const ownChannel = {
    channel_name: getRemoteControlProgramChannelName(CITIZEN.id),
  };

  await expect(
    authorizeRealtimeChannel(context, user, ownChannel),
  ).resolves.toBeUndefined();
  await expect(
    authorizeRealtimeChannel(context, ADMIN, ownChannel),
  ).resolves.toBeUndefined();
  for (const actor of [user, ADMIN])
    await expect(
      authorizeRealtimeChannel(context, actor, {
        channel_name: getRemoteControlProgramChannelName(OTHER_CITIZEN_ID),
      }),
    ).rejects.toThrow(FORBIDDEN);
  await expect(
    authorizeRealtimeChannel(context, createUser([]), ownChannel),
  ).rejects.toThrow(FORBIDDEN);
  await expect(
    authorizeRealtimeChannel(context, assumedUser, ownChannel),
  ).rejects.toThrow(FORBIDDEN);
});

test("the notification channel opens to the own citizen and to an admin who assumes the citizen, never to a different citizen", async () => {
  const { context } = createTestApplicationContext();
  const user = createUser([]);
  const assumedUser = createUser([], "admin-user");
  const ownChannel = { channel_name: getCitizenChannelName(CITIZEN.id) };

  for (const actor of [user, assumedUser])
    await expect(
      authorizeRealtimeChannel(context, actor, ownChannel),
    ).resolves.toBeUndefined();
  for (const actor of [user, assumedUser, ADMIN])
    await expect(
      authorizeRealtimeChannel(context, actor, {
        channel_name: getCitizenChannelName(OTHER_CITIZEN_ID),
      }),
    ).rejects.toThrow(FORBIDDEN);
});
