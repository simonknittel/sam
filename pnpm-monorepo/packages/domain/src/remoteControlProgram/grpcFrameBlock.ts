/**
 * The format of a block of frames of the gRPC interface. The desktop
 * companion uploads the frames as blocks, and the relay stores them as
 * blocks: the frames repeat most of their bytes, thus one compressed block
 * is far smaller than its frames.
 *
 * A block is the zstd compression of its frames, one after the other:
 *
 * - 4 bytes: the time of the frame, in milliseconds after the start of the
 *   block (unsigned, little-endian)
 * - 4 bytes: the number of the bytes of the message (unsigned, little-endian)
 * - the message in the wire format of protobuf
 *
 * This module has no compression, because the browser also loads the domain
 * package.
 */

/** The time and the number of the bytes of one frame */
export const GRPC_FRAME_HEADER_BYTES = 8;

export interface GrpcBlockFrame {
  /** After the start of the block */
  readonly offsetMilliseconds: number;
  readonly bytes: Uint8Array<ArrayBuffer>;
}

/** The bytes of the frames before the compression */
export const packGrpcFrames = (frames: readonly GrpcBlockFrame[]) => {
  const packed = new Uint8Array(
    frames.reduce(
      (length, { bytes }) => length + GRPC_FRAME_HEADER_BYTES + bytes.length,
      0,
    ),
  );
  const view = new DataView(packed.buffer);

  let position = 0;
  for (const { offsetMilliseconds, bytes } of frames) {
    view.setUint32(position, offsetMilliseconds, true);
    view.setUint32(position + 4, bytes.length, true);
    packed.set(bytes, position + GRPC_FRAME_HEADER_BYTES);
    position += GRPC_FRAME_HEADER_BYTES + bytes.length;
  }

  return packed;
};

/**
 * @param maximumFrames The limit of the frames. An empty frame has only its
 * header, thus the limit of the bytes permits a very large number of frames.
 * @throws Error when the bytes are not complete frames, or above the limit
 */
export const unpackGrpcFrames = (
  packed: Uint8Array,
  maximumFrames: number,
): GrpcBlockFrame[] => {
  const view = new DataView(
    packed.buffer,
    packed.byteOffset,
    packed.byteLength,
  );
  const frames: GrpcBlockFrame[] = [];

  let position = 0;
  while (position < packed.length) {
    if (frames.length === maximumFrames)
      throw new Error("The block has too many frames");
    if (position + GRPC_FRAME_HEADER_BYTES > packed.length)
      throw new Error("The block ends in the header of a frame");
    const offsetMilliseconds = view.getUint32(position, true);
    const start = position + GRPC_FRAME_HEADER_BYTES;
    const end = start + view.getUint32(position + 4, true);
    if (end > packed.length)
      throw new Error("The block ends in the message of a frame");

    frames.push({
      offsetMilliseconds,
      bytes: Uint8Array.from(packed.subarray(start, end)),
    });
    position = end;
  }

  return frames;
};
