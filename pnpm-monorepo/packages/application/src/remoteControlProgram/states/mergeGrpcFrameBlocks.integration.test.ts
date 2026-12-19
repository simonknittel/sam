import { prisma } from "@sam-monorepo/database";
import { UpMessageType } from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import { createTestApplicationContext } from "../../../test/applicationContext.js";
import { truncateAllTables } from "../../../test/database.js";
import {
  CHANGED_SETTINGS_FRAME,
  createCitizenActor,
  createGrpcFrameBlockContent,
  findStoredGrpcFrames,
  getTimeAfterNow,
  GRPC_ANNOUNCEMENT,
  PILOT_FRAME,
} from "../../../test/remoteControlProgram.js";
import { mergeGrpcFrameBlocks } from "./mergeGrpcFrameBlocks.js";
import { publishGrpcFrames } from "./publishGrpcFrames.js";
import { StateUploadMemory } from "./stateUploadMemory.js";

const RUNTIME_ID = "3f2b1c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d";
const OTHER_RUNTIME_ID = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";

beforeEach(async () => {
  await truncateAllTables();
});

const findBlocks = async () =>
  (
    await prisma.remoteControlProgramFrameBlock.findMany({
      orderBy: [{ runtimeId: "asc" }, { startedAt: "asc" }],
    })
  ).map(({ runtimeId, firstSequence, frameCount, mergedAt }) => ({
    runtimeId,
    firstSequence,
    frameCount,
    isMerged: mergedAt !== null,
  }));

test("merges the blocks of each completed minute of a stream without a change of the frames", async () => {
  const owner = await createCitizenActor("owner", [
    "login;manage",
    "remoteControlProgram;use",
  ]);
  const stateUploadMemory = new StateUploadMemory();
  const publishAt = (
    seconds: number,
    firstSequence: number,
    runtimeId = RUNTIME_ID,
  ) => {
    const now = getTimeAfterNow(seconds * 1_000);
    return publishGrpcFrames(
      createTestApplicationContext({ now, stateUploadMemory }).context,
      owner,
      {
        runtime_id: runtimeId,
        announcement: GRPC_ANNOUNCEMENT,
        message: {
          type: UpMessageType.GrpcFrameBlock,
          content: createGrpcFrameBlockContent(
            [PILOT_FRAME, CHANGED_SETTINGS_FRAME].map(({ frame }, index) => ({
              bytes: frame,
              observedAt: new Date(now.getTime() - 100 + index * 50),
            })),
            { sentAt: now, firstSequence },
          ),
        },
      },
    );
  };
  const mergeAt = (seconds: number) =>
    mergeGrpcFrameBlocks(
      createTestApplicationContext({ now: getTimeAfterNow(seconds * 1_000) })
        .context,
    );

  // Two blocks, then frames are missing, then the next minute
  await publishAt(1, 0);
  await publishAt(2, 2);
  await publishAt(3, 10);
  await publishAt(61, 12);
  await publishAt(5, 0, OTHER_RUNTIME_ID);
  const frames = await findStoredGrpcFrames();

  // The minute can still get frames
  await mergeAt(90);
  expect((await findBlocks()).some(({ isMerged }) => isMerged)).toBe(false);

  // The second run finds nothing to merge
  for (const seconds of [125, 130]) {
    await mergeAt(seconds);
    expect(await findBlocks()).toEqual([
      {
        runtimeId: RUNTIME_ID,
        firstSequence: 0n,
        frameCount: 4,
        isMerged: true,
      },
      {
        runtimeId: RUNTIME_ID,
        firstSequence: 10n,
        frameCount: 2,
        isMerged: true,
      },
      {
        runtimeId: RUNTIME_ID,
        firstSequence: 12n,
        frameCount: 2,
        isMerged: false,
      },
      {
        runtimeId: OTHER_RUNTIME_ID,
        firstSequence: 0n,
        frameCount: 2,
        isMerged: true,
      },
    ]);
  }

  const sortFrames = (values: typeof frames) =>
    values.toSorted(
      (first, second) =>
        first.observedAt.getTime() - second.observedAt.getTime(),
    );
  expect(sortFrames(await findStoredGrpcFrames())).toEqual(sortFrames(frames));

  // A restart of the relay service finds the position of the stream in a merged block
  stateUploadMemory.forgetRuntime({
    ownerId: owner.citizen!.id,
    runtimeId: OTHER_RUNTIME_ID,
  });
  await publishAt(6, 0, OTHER_RUNTIME_ID);
  expect(await findStoredGrpcFrames()).toHaveLength(frames.length);
});
