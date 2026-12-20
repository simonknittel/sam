import {
  findGrpcFrameMapping,
  readRawFrameFields,
  type GrpcFrameMapping,
  type RawFrameField,
} from "@sam-monorepo/domain";
import type { Actor } from "../../actor.js";
import type { ApplicationContext, RelayLiveFrame } from "../../context.js";
import { ForbiddenError } from "../../errors.js";
import { withSpan } from "../../withSpan.js";
import { RemoteControlProgramErrorMessage } from "../access/remoteControlProgramErrors.js";
import { requireRemoteControlProgramUse } from "../access/remoteControlProgramPermissions.js";
import { readGrpcFrameBlock } from "./grpcFrameBlocks.js";

/**
 * The database cannot have a much newer frame than the live lane of the relay
 * when the relay received its frame within this time
 */
const FRESH_LIVE_FRAME_MILLISECONDS = 5_000;

/** The newest frame of the owner with its decoded fields */
export interface OwnLatestRawFrame {
  readonly runtimeId: string;
  /** The time when the desktop companion received the frame */
  readonly observedAt: Date;
  /** The time of the arrival at the relay */
  readonly receivedAt: Date;
  readonly connectorVersion: number;
  /** For example "LIVE". Null when the connector does not know it. */
  readonly gameEnvironment: string | null;
  /** For example "13459838". Null when the connector does not know it. */
  readonly gameBuild: string | null;
  /** For example "5.0.202.10025". Null when the connector does not know it. */
  readonly gameVersion: string | null;
  /**
   * The version of the mapping of the game version. Null: no mapping applies,
   * thus the frame gave no values of the states.
   */
  readonly mappingVersion: number | null;
  /**
   * Each value of the frame with its path of field numbers (for example
   * `3.2.10.1`) and its official name (for example
   * `vehicle.state.shields.level`), in the order of the frame. Empty when the
   * frame does not decode.
   */
  readonly fields: RawFrameField[];
  /** The reason why the frame does not decode. Null when it decodes. */
  readonly decodeError: string | null;
}

export interface ReadOwnLatestRawFrameOutput {
  /** Null when the owner has no frame */
  readonly frame: OwnLatestRawFrame | null;
}

/** Null without a relay, without a live lane of the owner, or after a failed request */
const readNewestLiveFrame = async (
  { relay, log }: ApplicationContext,
  ownerCitizenId: string,
): Promise<RelayLiveFrame | null> => {
  if (!relay) return null;

  try {
    return await relay.readNewestLiveFrame(ownerCitizenId);
  } catch (error) {
    log.warn(
      "Failed to read the newest live frame from the relay service. The database gives the last stored frame.",
      { error },
    );
    return null;
  }
};

const readLastStoredFrame = async (
  { prisma }: ApplicationContext,
  ownerId: string,
): Promise<RelayLiveFrame | null> => {
  // The newest chunk of the hypertable first, thus the read stops at the first block
  const row = await prisma.remoteControlProgramFrameBlock.findFirst({
    where: { ownerId },
    orderBy: [{ startedAt: "desc" }, { endedAt: "desc" }],
    select: {
      runtimeId: true,
      connectorVersion: true,
      gameEnvironment: true,
      gameBuild: true,
      gameVersion: true,
      endedAt: true,
      receivedAt: true,
      block: true,
    },
  });
  if (!row) return null;

  const { block, endedAt, ...frameContext } = row;
  const frames = await readGrpcFrameBlock(block);
  const lastFrame = frames.at(-1);
  if (!lastFrame) throw new Error("A block has no frame");

  return { ...frameContext, bytes: lastFrame.bytes, observedAt: endedAt };
};

const readNewestFrame = async (
  context: ApplicationContext,
  ownerCitizenId: string,
): Promise<RelayLiveFrame | null> => {
  const liveFrame = await readNewestLiveFrame(context, ownerCitizenId);
  if (
    liveFrame &&
    context.now().getTime() - liveFrame.receivedAt.getTime() <=
      FRESH_LIVE_FRAME_MILLISECONDS
  )
    return liveFrame;

  const storedFrame = await readLastStoredFrame(context, ownerCitizenId);
  return liveFrame &&
    (storedFrame === null || liveFrame.observedAt >= storedFrame.observedAt)
    ? liveFrame
    : storedFrame;
};

const decodeRawFrame = (
  bytes: Uint8Array,
  mapping: GrpcFrameMapping | null,
): Pick<OwnLatestRawFrame, "fields" | "decodeError"> => {
  try {
    return {
      fields: readRawFrameFields(bytes, mapping?.frameDefinition ?? null),
      decodeError: null,
    };
  } catch (error) {
    return {
      fields: [],
      decodeError: error instanceof Error ? error.message : String(error),
    };
  }
};

/**
 * The newest frame of the actor (the owner) of all runtimes, decoded
 * into a flat list of fields: the owner sees what the game sends, also the
 * fields that the mapping does not use. The official definitions of the
 * mapping of the game version give the names and the types of the fields.
 * Without a mapping, or for a field that the definitions do not know, the
 * kind of a value is a guess. Only the own frames: no grant gives the raw
 * frames of a different owner.
 *
 * While the live lane of the owner is on, the frame comes from the memory of
 * the relay service. The history lane stores a frame only after some time.
 *
 * @throws ForbiddenError without `remoteControlProgram;use` or a citizen, for
 * an admin who assumes the user, or when the switch turned off the Remote
 * Control Program (the message of `RemoteControlProgramErrorMessage`)
 */
export const readOwnLatestRawFrame = (
  context: ApplicationContext,
  actor: Actor,
): Promise<ReadOwnLatestRawFrameOutput> =>
  withSpan(context, "readOwnLatestRawFrame", async (span) => {
    const citizen = requireRemoteControlProgramUse(actor);

    if (await context.isRemoteControlProgramTurnedOff())
      throw new ForbiddenError(
        RemoteControlProgramErrorMessage.ProgramTurnedOff,
      );

    const newestFrame = await readNewestFrame(context, citizen.id);
    if (!newestFrame) return { frame: null };

    const { bytes, ...frameContext } = newestFrame;
    const mapping = findGrpcFrameMapping(newestFrame.gameVersion);
    const decoded = decodeRawFrame(bytes, mapping);
    span.setAttributes({
      "remote_control_program.mapping_version": mapping?.version ?? "none",
      "remote_control_program.raw_frame_field_count": decoded.fields.length,
    });

    return {
      frame: {
        ...frameContext,
        mappingVersion: mapping?.version ?? null,
        ...decoded,
      },
    };
  });
