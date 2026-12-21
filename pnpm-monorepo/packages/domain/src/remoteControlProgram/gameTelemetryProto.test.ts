import { execFile } from "node:child_process";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { promisify } from "node:util";
import { expect, test } from "vitest";

const PACKAGE_FOLDER = join(import.meta.dirname, "..", "..");
const GENERATED_FOLDER = join(
  "src",
  "remoteControlProgram",
  "gameTelemetryProto",
);
const BIN_FOLDER = join(PACKAGE_FOLDER, "node_modules", ".bin");

const listGeneratedFiles = async (folder: string) =>
  (await readdir(folder, { recursive: true }))
    .filter((file) => file.endsWith(".ts"))
    .toSorted();

test(
  "the generated code is the code of the current .proto files",
  { timeout: 60_000 },
  async () => {
    const outputFolder = await mkdtemp(join(tmpdir(), "game-telemetry-proto-"));
    try {
      await promisify(execFile)(
        join(BIN_FOLDER, "buf"),
        ["generate", "--output", outputFolder],
        {
          cwd: PACKAGE_FOLDER,
          env: {
            ...process.env,
            PATH: `${BIN_FOLDER}${delimiter}${process.env.PATH}`,
          },
        },
      );

      const expectedFolder = join(outputFolder, GENERATED_FOLDER);
      const actualFolder = join(PACKAGE_FOLDER, GENERATED_FOLDER);
      const files = await listGeneratedFiles(expectedFolder);
      expect(await listGeneratedFiles(actualFolder)).toEqual(files);
      for (const file of files)
        expect(
          await readFile(join(actualFolder, file), "utf8"),
          `${file} is not current: run "pnpm run generate" in packages/domain`,
        ).toBe(await readFile(join(expectedFolder, file), "utf8"));
    } finally {
      await rm(outputFolder, { recursive: true, force: true });
    }
  },
);
