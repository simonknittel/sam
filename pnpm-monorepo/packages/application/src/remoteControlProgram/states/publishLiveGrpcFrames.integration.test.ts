import { prisma } from "@sam-monorepo/database";
import {
  AcknowledgementErrorCode,
  AcknowledgementResult,
  CapabilityId,
  GameEventType,
  type CurrentState,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import { createTestApplicationContext } from "../../../test/applicationContext.js";
import { truncateAllTables } from "../../../test/database.js";
import {
  CHANGED_SETTINGS_FRAME,
  createCitizenActor,
  createGrpcFrameBlock,
  createGrpcLiveFrames,
  DOWNED_FRAME,
  getTimeAfterNow,
  GRPC_ANNOUNCEMENT,
  HOUR_MILLISECONDS,
  LOG_FILE_ANNOUNCEMENT,
  NOT_DECODABLE_FRAME_BYTES,
  PILOT_FRAME,
  toExpectedStateValues,
} from "../../../test/remoteControlProgram.js";
import type { Actor } from "../../actor.js";
import { publishGrpcFrames } from "./publishGrpcFrames.js";
import { publishLiveGrpcFrames } from "./publishLiveGrpcFrames.js";
import { StateUploadMemory } from "./stateUploadMemory.js";

const RUNTIME_ID = "3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";

/** The frames with their times on the clock of the machine, after `TEST_NOW` */
type Frames = readonly (readonly [frame: string, observedAt: number])[];

beforeEach(async () => {
  await truncateAllTables();
});

const createOwner = () =>
  createCitizenActor("owner", ["login;manage", "remoteControlProgram;use"]);

/** The two lanes of one runtime. The times are milliseconds after `TEST_NOW`. */
const createLanes = (
  owner: Actor,
  { clockErrorMilliseconds = 0 }: { clockErrorMilliseconds?: number } = {},
) => {
  const memory = new StateUploadMemory();
  let nextSequence = 0;
  const createContextAt = (now: number) =>
    createTestApplicationContext({ now: getTimeAfterNow(now) }).context;
  const toMachineFrames = (frames: Frames) =>
    frames.map(([bytes, observedAt]) => ({
      bytes,
      observedAt: getTimeAfterNow(observedAt + clockErrorMilliseconds),
    }));

  return {
    publishLive: async (now: number, frames: Frames, sentAt = now) => {
      const output = await publishLiveGrpcFrames(
        createContextAt(now),
        owner,
        {
          runtime_id: RUNTIME_ID,
          announcement: GRPC_ANNOUNCEMENT,
          message: createGrpcLiveFrames(toMachineFrames(frames), {
            sentAt: getTimeAfterNow(sentAt + clockErrorMilliseconds),
          }),
        },
        memory,
      );
      if (output.result !== AcknowledgementResult.Accepted)
        throw new Error("The live message was refused");
      return output.states;
    },
    publishHistory: async (now: number, frames: Frames, sentAt = now) => {
      const firstSequence = nextSequence;
      nextSequence += frames.length;
      const output = await publishGrpcFrames(
        createContextAt(now),
        owner,
        {
          runtime_id: RUNTIME_ID,
          announcement: GRPC_ANNOUNCEMENT,
          message: createGrpcFrameBlock(toMachineFrames(frames), {
            sentAt: getTimeAfterNow(sentAt + clockErrorMilliseconds),
            observedUntil: getTimeAfterNow(sentAt + clockErrorMilliseconds),
            firstSequence,
          }),
        },
        memory,
      );
      if (output.result !== AcknowledgementResult.Accepted)
        throw new Error("The block was refused");
      return output.states;
    },
  };
};

const findPlayerStatus = (states: readonly CurrentState[]) => {
  const state = states.find(
    ({ capability_id }) => capability_id === CapabilityId.PlayerStatus,
  );
  if (state?.capability_id !== CapabilityId.PlayerStatus)
    throw new Error("The states have no player status");
  return state;
};

const findStoredPlayerStatus = () =>
  prisma.remoteControlProgramCurrentState.findFirstOrThrow({
    where: { capabilityId: CapabilityId.PlayerStatus },
    select: { observedAt: true, value: true },
  });

test("gives the newest states of a live message without a write", async () => {
  const owner = await createOwner();
  const { publishLive } = createLanes(owner);

  await expect(
    publishLive(1_000, [
      [PILOT_FRAME.frame, 500],
      [CHANGED_SETTINGS_FRAME.frame, 800],
    ]),
  ).resolves.toEqual(
    toExpectedStateValues(CHANGED_SETTINGS_FRAME).map((state) =>
      expect.objectContaining({
        ...state,
        observed_at: getTimeAfterNow(1_000).toISOString(),
        received_at: getTimeAfterNow(1_000).toISOString(),
      }),
    ),
  );

  await expect(prisma.remoteControlProgramCurrentState.count()).resolves.toBe(
    0,
  );
  await expect(prisma.remoteControlProgramFrameBlock.count()).resolves.toBe(0);
});

test("a block of the history lane puts no older value back, refreshes the arrival, and keeps the details of one frame", async () => {
  const owner = await createOwner();
  const { publishLive, publishHistory } = createLanes(owner);

  await publishHistory(0, [[PILOT_FRAME.frame, -100]]);
  // The event is only in this frame, and the next message starts with the same frame
  const downed = findPlayerStatus(
    await publishLive(1_000, [[DOWNED_FRAME.frame, 900]]),
  );
  expect(downed.value.last_life_event?.type).toBe(GameEventType.ActorDowned);
  const changed = findPlayerStatus(
    await publishLive(2_000, [
      [DOWNED_FRAME.frame, 897],
      [CHANGED_SETTINGS_FRAME.frame, 1_900],
    ]),
  );
  const expectedValue = {
    ...CHANGED_SETTINGS_FRAME.expected.player_status!,
    last_life_event: downed.value.last_life_event,
  };
  expect(changed.value).toEqual(expectedValue);

  // The block ends before the last live frame
  const confirmed = findPlayerStatus(
    await publishHistory(
      2_500,
      [
        [DOWNED_FRAME.frame, 898],
        [PILOT_FRAME.frame, 1_500],
      ],
      2_450,
    ),
  );
  expect(confirmed.value).toEqual(expectedValue);
  expect(confirmed.received_at).toBe(getTimeAfterNow(2_500).toISOString());
  expect(Date.parse(confirmed.observed_at)).toBeGreaterThan(
    Date.parse(changed.observed_at),
  );

  // A block without frames
  const refreshed = findPlayerStatus(await publishHistory(22_500, []));
  expect(refreshed.value).toEqual(expectedValue);
  expect(refreshed.received_at).toBe(getTimeAfterNow(22_500).toISOString());

  // A value that the live lane lost
  const corrected = findPlayerStatus(
    await publishHistory(42_500, [[PILOT_FRAME.frame, 30_000]]),
  );
  expect(corrected.value.vehicle?.has_lights_on).toBe(false);
});

test("both lanes correct the clock of the machine in the same way, thus the times never go back when the lanes alternate", async () => {
  const owner = await createOwner();
  const { publishLive, publishHistory } = createLanes(owner, {
    clockErrorMilliseconds: -HOUR_MILLISECONDS,
  });
  const deliveredTimes: number[] = [];
  const deliver = (states: readonly CurrentState[]) =>
    deliveredTimes.push(Date.parse(findPlayerStatus(states).observed_at));
  const getStoredTime = async () =>
    (await findStoredPlayerStatus()).observedAt.getTime();

  // The network is slow for some messages: 300 ms, 10 ms, 2 seconds
  deliver(await publishLive(1_300, [[PILOT_FRAME.frame, 900]], 1_000));
  deliver(await publishHistory(1_510, [[PILOT_FRAME.frame, 900]], 1_500));
  const firstStoredTime = await getStoredTime();
  expect(firstStoredTime).toBe(getTimeAfterNow(1_510).getTime());
  expect(firstStoredTime).toBeLessThanOrEqual(deliveredTimes.at(-1)!);

  deliver(await publishLive(4_000, [[PILOT_FRAME.frame, 1_900]], 2_000));
  expect(deliveredTimes.at(-1)).toBe(getTimeAfterNow(2_010).getTime());
  deliver(await publishHistory(4_100, [[PILOT_FRAME.frame, 1_900]], 4_050));
  expect(await getStoredTime()).toBe(getTimeAfterNow(4_060).getTime());
  deliver(await publishLive(4_300, [[PILOT_FRAME.frame, 4_200]], 4_250));

  expect(deliveredTimes).toEqual(
    deliveredTimes.toSorted((first, second) => first - second),
  );
  expect(new Set(deliveredTimes).size).toBe(deliveredTimes.length);
});

test("refuses a live message that is not valid, and gives no states for a frame that does not decode", async () => {
  const owner = await createOwner();
  const message = createGrpcLiveFrames(
    [{ bytes: PILOT_FRAME.frame, observedAt: getTimeAfterNow(0) }],
    { sentAt: getTimeAfterNow(0) },
  );
  const input = {
    runtime_id: RUNTIME_ID,
    announcement: GRPC_ANNOUNCEMENT,
    message,
  };
  const { context } = createTestApplicationContext();
  const memory = new StateUploadMemory();

  for (const { errorCode, ...changes } of [
    {
      message: { ...message, frames: new Uint8Array([1, 2, 3]) },
      errorCode: AcknowledgementErrorCode.MessageNotValid,
    },
    {
      message: {
        ...message,
        content: { ...message.content, frame_count: 2 },
      },
      errorCode: AcknowledgementErrorCode.MessageNotValid,
    },
    {
      announcement: LOG_FILE_ANNOUNCEMENT,
      errorCode: AcknowledgementErrorCode.CapabilityNotAnnounced,
    },
    // Unlike the history lane, the live lane needs the connector: a running game
    {
      announcement: { ...GRPC_ANNOUNCEMENT, connectors: [] },
      errorCode: AcknowledgementErrorCode.CapabilityNotAnnounced,
    },
  ])
    await expect(
      publishLiveGrpcFrames(context, owner, { ...input, ...changes }, memory),
    ).resolves.toEqual({ result: AcknowledgementResult.Refused, errorCode });

  await expect(
    publishLiveGrpcFrames(
      context,
      owner,
      {
        ...input,
        message: createGrpcLiveFrames(
          [
            {
              bytes: NOT_DECODABLE_FRAME_BYTES,
              observedAt: getTimeAfterNow(-100),
            },
          ],
          { sentAt: getTimeAfterNow(0) },
        ),
      },
      memory,
    ),
  ).resolves.toMatchObject({
    result: AcknowledgementResult.Accepted,
    states: [],
    newestFrame: {
      bytes: Uint8Array.from(Buffer.from(NOT_DECODABLE_FRAME_BYTES, "base64")),
      runtimeId: RUNTIME_ID,
      observedAt: getTimeAfterNow(-100),
    },
  });
});
