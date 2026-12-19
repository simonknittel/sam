import type { RemoteControlProgramFrameBlock } from "@sam-monorepo/database/client";
import type { GrpcBlockFrame } from "@sam-monorepo/domain";
import type { ApplicationContext } from "../../context.js";
import { withSpan } from "../../withSpan.js";
import {
  createGrpcFrameBlock,
  MAXIMUM_FRAMES_PER_STORED_BLOCK,
  MAXIMUM_STORED_BLOCK_BYTES,
  readGrpcFrameBlock,
} from "./grpcFrameBlocks.js";

const ONE_MINUTE_MILLISECONDS = 60_000;

/**
 * The blocks of one run. One runtime gives approximately 60 blocks each
 * minute. The next run continues with the other blocks.
 */
const MAXIMUM_BLOCKS_PER_RUN = 2_000;

type UnmergedBlock = Omit<RemoteControlProgramFrameBlock, "block" | "mergedAt">;

const getMinute = (time: Date) =>
  Math.floor(time.getTime() / ONE_MINUTE_MILLISECONDS);

/** The blocks of one group have the same key */
const toGroupKey = (block: UnmergedBlock) =>
  JSON.stringify([
    block.ownerId,
    block.runtimeId,
    block.connectorVersion,
    block.gameEnvironment,
    block.gameBuild,
    block.gameVersion,
    block.streamId,
    getMinute(block.startedAt),
  ]);

/**
 * The merged block has the numbers of its frames only through
 * `firstSequence` and `frameCount`, thus no frame can be missing between the
 * blocks of a stream
 */
const isNextInStream = (previous: UnmergedBlock, next: UnmergedBlock) =>
  previous.firstSequence === null ||
  next.firstSequence === previous.firstSequence + BigInt(previous.frameCount);

/** The blocks in the order of the query, in groups that become one block */
const groupBlocks = (blocks: readonly UnmergedBlock[]) => {
  const groups: UnmergedBlock[][] = [];
  let frameCount = 0;

  for (const block of blocks) {
    const group = groups.at(-1);
    const previous = group?.at(-1);
    if (
      group &&
      previous &&
      toGroupKey(previous) === toGroupKey(block) &&
      isNextInStream(previous, block) &&
      frameCount + block.frameCount <= MAXIMUM_FRAMES_PER_STORED_BLOCK
    ) {
      group.push(block);
      frameCount += block.frameCount;
      continue;
    }

    groups.push([block]);
    frameCount = block.frameCount;
  }

  return groups;
};

const mergeGroup = async (
  { prisma }: ApplicationContext,
  group: readonly UnmergedBlock[],
  now: Date,
) => {
  const [first] = group;
  const last = group.at(-1);
  if (!first || !last) return;

  const ids = group.map(({ id }) => id);
  // The start time lets the database read only the chunk of the blocks
  const where = {
    id: { in: ids },
    startedAt: { gte: first.startedAt, lte: last.startedAt },
    mergedAt: null,
  };
  if (group.length === 1) {
    await prisma.remoteControlProgramFrameBlock.updateMany({
      where,
      data: { mergedAt: now },
    });
    return;
  }

  const rows = await prisma.remoteControlProgramFrameBlock.findMany({
    where,
    select: { id: true, block: true },
  });
  const bytesById = new Map(rows.map(({ id, block }) => [id, block]));
  const frames: GrpcBlockFrame[] = [];
  for (const { id, startedAt } of group) {
    const bytes = bytesById.get(id);
    if (!bytes) return;
    const offset = startedAt.getTime() - first.startedAt.getTime();
    for (const frame of await readGrpcFrameBlock(
      bytes,
      MAXIMUM_STORED_BLOCK_BYTES,
    ))
      frames.push({
        ...frame,
        offsetMilliseconds: frame.offsetMilliseconds + offset,
      });
  }

  const block = await createGrpcFrameBlock(frames);
  await prisma.$transaction(async (transaction) => {
    const { count } =
      await transaction.remoteControlProgramFrameBlock.deleteMany({ where });
    // A second relay service (during a deployment) merged the blocks in the meantime
    if (count !== group.length)
      throw new Error("The blocks of a minute changed during their merge");

    await transaction.remoteControlProgramFrameBlock.create({
      data: {
        ownerId: first.ownerId,
        runtimeId: first.runtimeId,
        connectorVersion: first.connectorVersion,
        gameEnvironment: first.gameEnvironment,
        gameBuild: first.gameBuild,
        gameVersion: first.gameVersion,
        streamId: first.streamId,
        firstSequence: first.firstSequence,
        frameCount: frames.length,
        startedAt: first.startedAt,
        endedAt: last.endedAt,
        receivedAt: last.receivedAt,
        block,
        mergedAt: now,
      },
      select: { id: true },
    });
  });
};

/**
 * Merges the blocks of the frames of each runtime of each completed minute
 * into one block. The frames repeat most of their bytes, thus one block for
 * each minute needs less than half of the space of one block for each
 * second. The relay service calls it each minute. It changes no frame and no
 * time.
 *
 * A group with an error stays as it is, and the next run tries it again.
 */
export const mergeGrpcFrameBlocks = (context: ApplicationContext) =>
  withSpan(context, "mergeGrpcFrameBlocks", async (span) => {
    const now = context.now();
    const completedBefore = new Date(
      (getMinute(now) - 1) * ONE_MINUTE_MILLISECONDS,
    );
    const blocks = await context.prisma.remoteControlProgramFrameBlock.findMany(
      {
        where: {
          mergedAt: null,
          startedAt: { lt: completedBefore },
          // More blocks of a minute from the buffer of the desktop companion can follow
          receivedAt: { lt: completedBefore },
        },
        orderBy: [
          { ownerId: "asc" },
          { runtimeId: "asc" },
          { startedAt: "asc" },
          { firstSequence: "asc" },
        ],
        take: MAXIMUM_BLOCKS_PER_RUN,
        omit: { block: true, mergedAt: true },
      },
    );
    const groups = groupBlocks(blocks);
    span.setAttributes({
      "remote_control_program.unmerged_block_count": blocks.length,
      "remote_control_program.merged_block_count": groups.length,
    });

    for (const group of groups)
      try {
        await mergeGroup(context, group, now);
      } catch (error) {
        context.log.error("Failed to merge the blocks of gRPC frames", {
          ownerCitizenId: group[0]?.ownerId,
          runtimeId: group[0]?.runtimeId,
          startedAt: group[0]?.startedAt,
          error,
        });
      }
  });
