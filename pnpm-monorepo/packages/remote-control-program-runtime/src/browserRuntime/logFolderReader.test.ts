import { readFile } from "node:fs/promises";
import { afterEach, expect, test, vi } from "vitest";
import { listLogFiles } from "../logFile/listLogFiles.js";
import { createLogFileReader } from "../logFile/logFileReader.js";
import { createLogFolderReader } from "./logFolderReader.js";
import type { LogParser } from "./logParserClient.js";

const ALL_TIME = { start: null, end: null };

class FakeFile {
  readonly kind = "file";
  readonly name: string;
  readonly #content: string;

  constructor(name: string, content: string) {
    this.name = name;
    this.#content = content;
  }

  getFile() {
    return Promise.resolve(new File([this.#content], this.name));
  }
}

/** The error of the File System Access API for a missing entry or an entry of the other kind */
const createLookupError = (name: string, entry: unknown) =>
  new DOMException(name, entry ? "TypeMismatchError" : "NotFoundError");

/** The error of the File System Access API for a folder without the access of the operating system */
const createReadError = (name: string) =>
  new DOMException(name, "NotReadableError");

/** A folder of the File System Access API, with the files in memory */
class FakeFolder {
  readonly kind = "directory";
  readonly name: string;
  isReadable = true;
  readonly #entries = new Map<string, FakeFolder | FakeFile>();

  constructor(name: string) {
    this.name = name;
  }

  getOrCreateFolder(name: string) {
    const entry = this.#entries.get(name);
    if (entry instanceof FakeFolder) return entry;

    const folder = new FakeFolder(name);
    this.#entries.set(name, folder);
    return folder;
  }

  writeFile(name: string, content: string) {
    this.#entries.set(name, new FakeFile(name, content));
  }

  getFileHandle(name: string) {
    if (!this.isReadable) return Promise.reject(createReadError(name));

    const entry = this.#entries.get(name);
    return entry instanceof FakeFile
      ? Promise.resolve(entry)
      : Promise.reject(createLookupError(name, entry));
  }

  getDirectoryHandle(name: string) {
    if (!this.isReadable) return Promise.reject(createReadError(name));

    const entry = this.#entries.get(name);
    return entry instanceof FakeFolder
      ? Promise.resolve(entry)
      : Promise.reject(createLookupError(name, entry));
  }

  values() {
    const { isReadable, name } = this;
    const entries = Array.from(this.#entries.values());
    return (async function* () {
      if (!isReadable) throw createReadError(name);
      yield* entries;
    })();
  }

  /** The folder at the path. A missing folder is an error. */
  getFolder(path: string) {
    return path.split("/").reduce<FakeFolder>((parent, name) => {
      const entry = parent.#entries.get(name);
      if (!(entry instanceof FakeFolder))
        throw new Error(`The folder ${name} is missing`);
      return entry;
    }, this);
  }
}

/** A tree of folders with the files at the paths, which use `/` */
const createFolderTree = (
  name: string,
  files: Iterable<readonly [path: string, content: string]>,
) => {
  const root = new FakeFolder(name);
  for (const [path, content] of files) {
    const folderNames = path.split("/");
    const fileName = folderNames.pop()!;
    folderNames
      .reduce(
        (parent, folderName) => parent.getOrCreateFolder(folderName),
        root,
      )
      .writeFile(fileName, content);
  }
  return root;
};

interface LayoutListing {
  readonly environment_folders: readonly string[];
  readonly log_files: readonly string[];
}

interface LayoutSelection extends LayoutListing {
  readonly selected_folder: string;
  readonly browser_runtime?: LayoutListing;
}

/** The shared test data in the root of the repository (see its `README.md`) */
const { cases: layoutCases } = JSON.parse(
  await readFile(
    new URL(
      "../../../../../remote-control-program-fixtures/log-folder-layouts/cases.json",
      import.meta.url,
    ),
    { encoding: "utf8" },
  ),
) as {
  readonly cases: readonly {
    readonly files: readonly string[];
    readonly selections: readonly LayoutSelection[];
  }[];
};

test.each(
  layoutCases.flatMap(({ files, selections }) =>
    selections.map((selection) => ({ files, ...selection })),
  ),
)(
  "lists the log files for the selected folder $selected_folder",
  async ({ files, selected_folder, browser_runtime, ...listing }) => {
    const expected = browser_runtime ?? listing;
    const folder = createFolderTree(
      "",
      files.map((path) => [path, ""] as const),
    ).getFolder(selected_folder);
    /** The paths of the listing start at the selected folder */
    const parentPath = selected_folder.split("/").slice(0, -1).join("/");

    const { environmentFolderCount, logFiles, failedFileCount } =
      await listLogFiles(
        folder as unknown as FileSystemDirectoryHandle,
        new Map(),
      );

    expect({
      environmentFolderCount,
      failedFileCount,
      logFiles: logFiles
        .map(({ path }) => (parentPath ? `${parentPath}/${path}` : path))
        .toSorted(),
    }).toEqual({
      environmentFolderCount: expected.environment_folders.length,
      failedFileCount: 0,
      logFiles: expected.log_files.toSorted(),
    });
  },
);

const joinLine = (port: number) =>
  `<2026-11-25T20:00:00.000Z> [Notice] <Join PU> address[35.187.166.216] port[${port}] shard[pub_euw1b_9873572_100] locationId[-281470681677823] [Team_GameServices][GIM][Matchmaking]`;

/** A log file of the game with the lines of its header, and one join */
const createLogFileContent = (
  environment: string,
  build: string,
  port: number,
) =>
  [
    `<2026-11-25T19:42:06.738Z> BackupNameAttachment=" Build(${build}) 25 Nov 26 (20 41 58)"  -- used by backup system`,
    "<2026-11-25T19:42:06.738Z> Log started on Wed Nov 25 19:42:06 2026",
    `<2026-11-25T19:42:06.738Z> Executable: C:\\Program Files\\Roberts Space Industries\\StarCitizen\\${environment}\\Bin64\\StarCitizen.exe`,
    "<2026-11-25T19:42:06.738Z> FileVersion: 4.10.201.48085",
    joinLine(port),
    "",
  ].join("\r\n");

const LIVE_BUILD = "13220821";
const PTU_BUILD = "13284307";
/** A session of the build before */
const OLDER_LIVE_BUILD = "13198765";

const BACKUP_PATH = `StarCitizen/LIVE/logbackups/Game Build(${OLDER_LIVE_BUILD}) 24 Nov 26 (18 48 53).log`;

/** The folder of the launcher with LIVE and PTU */
const createLauncherFolder = () =>
  createFolderTree(
    "Roberts Space Industries",
    Object.entries({
      "StarCitizen/LIVE/Game.log": createLogFileContent(
        "LIVE",
        LIVE_BUILD,
        1101,
      ),
      [BACKUP_PATH]: createLogFileContent("LIVE", OLDER_LIVE_BUILD, 1103),
      "StarCitizen/PTU/Game.log": createLogFileContent("PTU", PTU_BUILD, 1102),
    }),
  );

/** The parser of the Web Worker, in the thread of the test */
const createParser = (): LogParser => {
  const readLogFiles = createLogFileReader();
  return {
    parse: (files) => readLogFiles(files),
    stopReads: () => {},
    terminate: () => {},
  };
};

const readFolder = async (folder: FakeFolder) => {
  const reader = createLogFolderReader(
    folder as unknown as FileSystemDirectoryHandle,
    createParser(),
  );
  const { matches, hasEnvironmentFolder, failedFileCount } = await reader.read([
    ALL_TIME,
  ]);

  return {
    hasEnvironmentFolder,
    failedFileCount,
    entries: matches
      .map(({ rawLine, gameEnvironment, gameBuild }) => ({
        port: Number(/port\[(?<port>\d+)\]/.exec(rawLine)?.groups?.port),
        gameEnvironment,
        gameBuild,
      }))
      .toSorted((first, second) => first.port - second.port),
  };
};

afterEach(() => {
  vi.restoreAllMocks();
});

test("the reader gives each entry the header of its own file", async () => {
  expect(await readFolder(createLauncherFolder())).toEqual({
    hasEnvironmentFolder: true,
    failedFileCount: 0,
    // The game environment is the name of the folder in the header, not its path
    entries: [
      { port: 1101, gameEnvironment: "LIVE", gameBuild: LIVE_BUILD },
      { port: 1102, gameEnvironment: "PTU", gameBuild: PTU_BUILD },
      { port: 1103, gameEnvironment: "LIVE", gameBuild: OLDER_LIVE_BUILD },
    ],
  });
});

test("an unreadable logbackups/ of one environment folder does not stop the read of the others, but an unreadable selected folder does", async () => {
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  const launcherFolder = createLauncherFolder();
  launcherFolder.getFolder("StarCitizen/LIVE/logbackups").isReadable = false;

  const { hasEnvironmentFolder, failedFileCount, entries } =
    await readFolder(launcherFolder);

  expect(hasEnvironmentFolder).toBe(true);
  expect(failedFileCount).toBe(1);
  expect(entries.map(({ port }) => port)).toEqual([1101, 1102]);

  launcherFolder.isReadable = false;
  await expect(readFolder(launcherFolder)).rejects.toThrow(DOMException);
});
