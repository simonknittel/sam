import { FIRST_IMAGE_BYTES_LENGTH } from "@sam-monorepo/application";
import { randomBytes } from "node:crypto";
import sharp from "sharp";
import { describe, expect, test, vi } from "vitest";
import { readImageDimensions } from "./sharpImageReader";

/** Rotates the displayed image by 90°, thus width and height swap */
const ROTATED_ORIENTATION = 6;

/**
 * Noise does not compress, thus each sample is larger than the first bytes
 * that the probe reads
 */
const createNoise = () =>
  sharp(randomBytes(400 * 300 * 3), {
    raw: { width: 400, height: 300, channels: 3 },
  });

describe("read image dimensions", () => {
  test.each([
    {
      format: "JPEG",
      create: () =>
        createNoise().jpeg().withMetadata({ orientation: ROTATED_ORIENTATION }),
      isReadFromFirstBytes: true,
    },
    {
      /** The embedded CMYK profile of libvips has approximately 1 MB */
      format: "JPEG with an ICC profile larger than the first bytes",
      create: () =>
        createNoise()
          .withMetadata({ orientation: ROTATED_ORIENTATION, icc: "cmyk" })
          .jpeg(),
      isReadFromFirstBytes: false,
    },
  ])(
    "gives the same displayed dimensions from the first bytes of a $format as from all bytes",
    async ({ create, isReadFromFirstBytes }) => {
      const image = await create().toBuffer();
      expect(image.length).toBeGreaterThan(FIRST_IMAGE_BYTES_LENGTH);

      const readAllBytes = vi.fn(() => Promise.resolve(new Uint8Array(image)));
      const fromFirstBytes = await readImageDimensions(
        image.subarray(0, FIRST_IMAGE_BYTES_LENGTH),
        readAllBytes,
      );

      expect(fromFirstBytes).toEqual({ width: 300, height: 400 });
      expect(fromFirstBytes).toEqual(await readImageDimensions(image));
      expect(readAllBytes).toHaveBeenCalledTimes(isReadFromFirstBytes ? 0 : 1);
    },
  );

  test("gives up when the full image is no longer available", async () => {
    const image = await createNoise().gif().toBuffer();

    await expect(
      readImageDimensions(image.subarray(0, FIRST_IMAGE_BYTES_LENGTH), () =>
        Promise.resolve(null),
      ),
    ).resolves.toBeNull();
  });
});
