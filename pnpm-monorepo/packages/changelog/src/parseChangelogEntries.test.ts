import { AppId, ChangelogEntryKind } from "@sam-monorepo/domain";
import { expect, test } from "vitest";
import { parseChangelogEntries } from "./parseChangelogEntries.js";

const VALID_HEADER = [
  "key: 2026-12-06-wiederholbare-tasks",
  "date: 2026-12-06",
  "title: Wiederholbare Tasks",
  "kind: change",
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

const IMAGE = { src: "/_next/static/media/task.png", width: 480, height: 320 };

const ASSETS = { "../assets/task.png": IMAGE };

const createEntryFile = (header: string, body: string) =>
  `---\n${header}\n---\n\n${body}\n`;

test("reads the header, the text and the images of an entry", () => {
  expect(
    parseChangelogEntries(
      {
        "./2026-12-06-wiederholbare-tasks.md": createEntryFile(
          VALID_HEADER,
          VALID_BODY,
        ),
      },
      ASSETS,
    ),
  ).toEqual([
    {
      key: "2026-12-06-wiederholbare-tasks",
      date: "2026-12-06",
      title: "Wiederholbare Tasks",
      kind: ChangelogEntryKind.Change,
      apps: [AppId.Tasks],
      isTracked: true,
      requiresPermission: { resource: "task", action: "read" },
      markdown: VALID_BODY,
      images: [{ path: "../assets/task.png", image: IMAGE }],
    },
  ]);
});

test("a broken header fails", () => {
  expect(() =>
    parseChangelogEntries(
      {
        "./2026-12-06-wiederholbare-tasks.md": createEntryFile(
          VALID_HEADER.replace("kind: change", "kind: Neuigkeit"),
          VALID_BODY,
        ),
      },
      ASSETS,
    ),
  ).toThrow(/entries\/2026-12-06-wiederholbare-tasks\.md: kind:/);
});

test("a copied entry with the key of its original fails", () => {
  const entryFile = createEntryFile(VALID_HEADER, VALID_BODY);

  expect(() =>
    parseChangelogEntries(
      {
        "./2026-12-06-wiederholbare-tasks.md": entryFile,
        "./2026-12-07-wiederholbare-tasks.md": entryFile,
      },
      ASSETS,
    ),
  ).toThrow(
    'entries/2026-12-07-wiederholbare-tasks.md: The key "2026-12-06-wiederholbare-tasks" is not the file name',
  );
});

test("a missing image fails", () => {
  expect(() =>
    parseChangelogEntries(
      {
        "./2026-12-06-wiederholbare-tasks.md": createEntryFile(
          VALID_HEADER,
          "![](../assets/missing.png)",
        ),
      },
      ASSETS,
    ),
  ).toThrow(
    "entries/2026-12-06-wiederholbare-tasks.md: The image ../assets/missing.png does not exist",
  );
});
