import {
  findGrpcFrameMapping,
  findRawFrameFieldLabel,
  readRawFrameFields,
  type GrpcFrameFieldLabel,
  type GrpcFrameMapping,
  type RawFrameField,
} from "@sam-monorepo/domain";
import type { Actor } from "../../actor.js";
import type { ApplicationContext } from "../../context.js";
import { ForbiddenError } from "../../errors.js";
import { withSpan } from "../../withSpan.js";
import { RemoteControlProgramErrorMessage } from "../access/remoteControlProgramErrors.js";
import { requireRemoteControlProgramUse } from "../access/remoteControlProgramPermissions.js";

/**
 * A field of the raw frame with its place in the values of the states. Null:
 * the mapping of the game version names no place for it, or no mapping
 * applies.
 */
export type LabeledRawFrameField = RawFrameField & {
  readonly label: GrpcFrameFieldLabel | null;
};

/** The newest raw frame of the owner with its decoded fields */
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
   * `3.2.10.1`), in the order of the frame. Empty when the frame does not
   * decode.
   */
  readonly fields: LabeledRawFrameField[];
  /** The reason why the frame does not decode. Null when it decodes. */
  readonly decodeError: string | null;
}

export interface ReadOwnLatestRawFrameOutput {
  /** Null when the owner has no raw frame */
  readonly frame: OwnLatestRawFrame | null;
}

const decodeRawFrame = (
  bytes: Uint8Array,
  mapping: GrpcFrameMapping | null,
): Pick<OwnLatestRawFrame, "fields" | "decodeError"> => {
  try {
    return {
      fields: readRawFrameFields(bytes, mapping?.packedFloatPaths ?? []).map(
        (field) => ({
          ...field,
          label: mapping
            ? findRawFrameFieldLabel(mapping.fieldLabels, field.path)
            : null,
        }),
      ),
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
 * The newest raw frame of the actor (the owner) of all runtimes, decoded
 * into a flat list of fields without the definitions of a mapping: the
 * owner sees what the game sends, also the fields whose meaning is not
 * clear. The fields of the packed floats of the mapping of the game version
 * are numbers. Only the own frames: no grant gives the raw frames of a
 * different owner. The relay keeps at most one frame each second for each
 * runtime (see `publishGrpcFrames()`).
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

    // The newest chunk of the hypertable first, thus the read stops at the first frame
    const row = await context.prisma.remoteControlProgramRawFrame.findFirst({
      where: { ownerId: citizen.id },
      orderBy: [{ observedAt: "desc" }, { receivedAt: "desc" }],
      select: {
        runtimeId: true,
        connectorVersion: true,
        gameEnvironment: true,
        gameBuild: true,
        gameVersion: true,
        observedAt: true,
        receivedAt: true,
        bytes: true,
      },
    });
    if (!row) return { frame: null };

    const mapping = findGrpcFrameMapping(row.gameVersion);
    const { bytes, ...frameContext } = row;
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
