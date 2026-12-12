import { AppId, ChangelogEntryKind } from "@sam-monorepo/domain";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, test } from "vitest";
import {
  readChangelogEntryFiles,
  type ChangelogDirectories,
} from "./generateChangelogIndex.mjs";

const VALID_HEADER = [
  "key: 2026-12-06-wiederholbare-tasks",
  "date: 2026-12-06",
  "title: Wiederholbare Tasks",
  "kind: Änderung",
  "apps:",
  "  - tasks",
  "tracked: true",
  "requires_permission:",
  "  resource: task",
  "  action: read",
].join("\n");

const VALID_BODY = [
  "Ein Task bleibt jetzt offen. Deine [Freigaben](sharing-popover:grants) findest du oben.",
  "",
  "[![](../assets/task.png)](../assets/task.png)",
].join("\n");

const createEntryFile = (header: string, body: string) =>
  `---\n${header}\n---\n\n${body}\n`;

describe("readChangelogEntryFiles", () => {
  let directories: ChangelogDirectories;

  beforeEach(async () => {
    const root = await mkdtemp(path.join(tmpdir(), "changelog-"));
    directories = {
      entries: path.join(root, "entries"),
      assets: path.join(root, "assets"),
    };
    await mkdir(directories.entries);
    await mkdir(directories.assets);
    await writeFile(path.join(directories.assets, "task.png"), "");
  });

  afterEach(async () => {
    await rm(path.dirname(directories.entries), { recursive: true });
  });

  const writeEntry = (fileName: string, content: string) =>
    writeFile(path.join(directories.entries, fileName), content);

  test("reads the header, the text and the images of an entry", async () => {
    await writeEntry(
      "2026-12-06-wiederholbare-tasks.md",
      createEntryFile(VALID_HEADER, VALID_BODY),
    );

    await expect(readChangelogEntryFiles(directories)).resolves.toEqual([
      {
        header: {
          key: "2026-12-06-wiederholbare-tasks",
          date: "2026-12-06",
          title: "Wiederholbare Tasks",
          kind: ChangelogEntryKind.Change,
          apps: [AppId.Tasks],
          tracked: true,
          requires_permission: { resource: "task", action: "read" },
        },
        markdown: VALID_BODY,
        assetFileNames: ["task.png"],
      },
    ]);
  });

  test("a broken header fails", async () => {
    await writeEntry(
      "2026-12-06-wiederholbare-tasks.md",
      createEntryFile(
        VALID_HEADER.replace("kind: Änderung", "kind: Neuigkeit"),
        VALID_BODY,
      ),
    );

    await expect(readChangelogEntryFiles(directories)).rejects.toThrow(
      /entries\/2026-12-06-wiederholbare-tasks\.md: kind:/,
    );
  });

  test("a copied entry with the key of its original fails", async () => {
    const entry = createEntryFile(VALID_HEADER, VALID_BODY);
    await writeEntry("2026-12-06-wiederholbare-tasks.md", entry);
    await writeEntry("2026-12-07-wiederholbare-tasks.md", entry);

    await expect(readChangelogEntryFiles(directories)).rejects.toThrow(
      'entries/2026-12-07-wiederholbare-tasks.md: The key "2026-12-06-wiederholbare-tasks" is not the file name',
    );
  });

  test("a missing image fails", async () => {
    await writeEntry(
      "2026-12-06-wiederholbare-tasks.md",
      createEntryFile(VALID_HEADER, "![](../assets/missing.png)"),
    );

    await expect(readChangelogEntryFiles(directories)).rejects.toThrow(
      "entries/2026-12-06-wiederholbare-tasks.md: The image ../assets/missing.png does not exist",
    );
  });
});
