import { prisma } from "@sam-monorepo/database";
import { CapabilityId } from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
} from "../../../test/applicationContext.js";
import { truncateAllTables } from "../../../test/database.js";
import {
  createCitizenActor,
  createFieldHistoryPeriod,
  createHistoryGrantRow,
  createShareGrantRow,
  EVERYONE_GRANTEE,
  getTimeBeforeNow,
  HOUR_MILLISECONDS,
  MINUTE_MILLISECONDS,
  toCitizenGrantee,
  TWO_HOURS_AGO,
} from "../../../test/remoteControlProgram.js";
import type { Actor } from "../../actor.js";
import { ForbiddenError } from "../../errors.js";
import { RemoteControlProgramErrorMessage } from "../access/remoteControlProgramErrors.js";
import {
  listStateFieldGameEnvironments,
  listStateFieldGameEnvironmentsInputSchema,
} from "./listStateFieldGameEnvironments.js";

const STATE_PERMISSIONS = ["login;manage", "remoteControlProgram;use"];

beforeEach(async () => {
  await truncateAllTables();
});

const createWalletBalanceRow = (
  ownerId: string,
  hoursAgo: number,
  gameEnvironment: string | null,
) =>
  createFieldHistoryPeriod(
    ownerId,
    [[getTimeBeforeNow(hoursAgo * HOUR_MILLISECONDS), 1_000]],
    { gameEnvironment },
  );

const listGameEnvironments = (viewer: Actor, ownerCitizenId: string) =>
  listStateFieldGameEnvironments(
    createTestApplicationContext().context,
    viewer,
    listStateFieldGameEnvironmentsInputSchema.parse({
      capability_id: CapabilityId.WalletBalance,
      field_path: "balance",
      owner_citizen_id: ownerCitizenId,
    }),
  );

test("gives the game environments of the history of the owner that the viewer can read", async () => {
  const [owner, otherOwner, historyViewer, liveViewer, viewerWithoutGrant] =
    await Promise.all(
      [
        "owner",
        "otherOwner",
        "historyViewer",
        "liveViewer",
        "viewerWithoutGrant",
      ].map((handle) => createCitizenActor(handle, STATE_PERMISSIONS)),
    );
  const ownerId = owner!.citizen!.id;
  const historyGrant = await createHistoryGrantRow(
    ownerId,
    toCitizenGrantee(historyViewer!.citizen!.id),
    undefined,
    [CapabilityId.WalletBalance],
  );
  await createShareGrantRow(
    ownerId,
    toCitizenGrantee(liveViewer!.citizen!.id),
    { startsAt: TWO_HOURS_AGO },
    [CapabilityId.WalletBalance],
  );
  await createHistoryGrantRow(
    otherOwner!.citizen!.id,
    EVERYONE_GRANTEE,
    undefined,
    [CapabilityId.WalletBalance],
  );
  // Older data, then the live window before and after the start of the live grant
  await createWalletBalanceRow(ownerId, 12, "LIVE");
  await createWalletBalanceRow(ownerId, 12, "LIVE");
  await createWalletBalanceRow(ownerId, 11, null);
  await createWalletBalanceRow(ownerId, 5, "EPTU");
  await createWalletBalanceRow(ownerId, 1, "PTU");
  await createWalletBalanceRow(otherOwner!.citizen!.id, 12, "HOTFIX");
  // The first balance of this period is after the history that a history grant gives
  await createFieldHistoryPeriod(
    ownerId,
    [
      [getTimeBeforeNow(5 * HOUR_MILLISECONDS), 1_000],
      [getTimeBeforeNow(4 * HOUR_MILLISECONDS), null],
    ],
    {
      gameEnvironment: "TECH-PREVIEW",
      startedAt: getTimeBeforeNow(9 * HOUR_MILLISECONDS),
      endedAt: getTimeBeforeNow(HOUR_MILLISECONDS),
    },
  );
  // This balance continues into the time of the live grant
  await createFieldHistoryPeriod(
    ownerId,
    [[getTimeBeforeNow(6 * HOUR_MILLISECONDS), 1_000]],
    {
      gameEnvironment: "WAVE-1",
      endedAt: getTimeBeforeNow(HOUR_MILLISECONDS),
    },
  );

  await expect(listGameEnvironments(owner!, ownerId)).resolves.toEqual({
    gameEnvironments: ["EPTU", "LIVE", "PTU", "TECH-PREVIEW", "WAVE-1", null],
    hasMoreGameEnvironments: false,
  });
  await expect(
    listGameEnvironments(historyViewer!, ownerId),
  ).resolves.toMatchObject({ gameEnvironments: ["LIVE", null] });
  await expect(
    listGameEnvironments(liveViewer!, ownerId),
  ).resolves.toMatchObject({ gameEnvironments: ["PTU", "WAVE-1"] });
  await expect(
    listGameEnvironments(viewerWithoutGrant!, ownerId),
  ).resolves.toMatchObject({ gameEnvironments: [] });

  await prisma.shareGrant.update({
    where: { id: historyGrant.id },
    data: { revokedAt: getTimeBeforeNow(MINUTE_MILLISECONDS) },
  });
  await expect(
    listGameEnvironments(historyViewer!, ownerId),
  ).resolves.toMatchObject({ gameEnvironments: [] });

  await expect(
    listGameEnvironments(
      createTestActor({
        userId: historyViewer!.userId,
        citizen: historyViewer!.citizen,
        permissionStrings: ["login;manage"],
      }),
      ownerId,
    ),
  ).rejects.toThrow(
    new ForbiddenError(RemoteControlProgramErrorMessage.PermissionMissing),
  );
});
