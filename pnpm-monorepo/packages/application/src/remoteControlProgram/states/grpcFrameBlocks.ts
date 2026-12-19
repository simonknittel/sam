import {
  GRPC_CONNECTOR,
  GRPC_FRAME_HEADER_BYTES,
  packGrpcFrames,
  unpackGrpcFrames,
  type GrpcBlockFrame,
} from "@sam-monorepo/domain";
import { promisify } from "node:util";
import { zstdCompress, zstdDecompress } from "node:zlib";

const compress = promisify(zstdCompress);
const decompress = promisify(zstdDecompress);

/**
 * The frames of one block in the database: the relay merges the blocks of one
 * minute. Far above the frames of the game in one minute (approximately
 * 1,200).
 */
export const MAXIMUM_FRAMES_PER_STORED_BLOCK = 3_000;

/** The bytes of the frames of the largest block in the database */
export const MAXIMUM_STORED_BLOCK_BYTES =
  (GRPC_FRAME_HEADER_BYTES + GRPC_CONNECTOR.maximumFrameBytes) *
  MAXIMUM_FRAMES_PER_STORED_BLOCK;

/** The compressed block of the frames (see `grpcFrameBlock.ts` of the domain) */
export const createGrpcFrameBlock = async (
  frames: readonly GrpcBlockFrame[],
): Promise<Uint8Array<ArrayBuffer>> =>
  Uint8Array.from(await compress(packGrpcFrames(frames)));

/**
 * The frames of a compressed block
 *
 * @param maximumBytes The limit of the bytes after the decompression. A small
 * block of a client can contain a very large number of bytes.
 * @throws Error when the block is not valid, or above the limit
 */
export const readGrpcFrameBlock = async (
  block: Uint8Array,
  maximumBytes: number,
) =>
  unpackGrpcFrames(await decompress(block, { maxOutputLength: maximumBytes }));
