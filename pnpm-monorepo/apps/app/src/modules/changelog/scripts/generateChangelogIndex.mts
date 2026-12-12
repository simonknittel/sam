/**
 * Reads the changelog entries (`entries/*.md`), checks them and writes
 * `generated/changelogEntries.ts`: the entries with static imports of their
 * images. Next.js thus knows the size of each image and bundles the entries.
 * The scripts of the app run this file before `dev`, `build`, `lint`,
 * `typecheck` and `test`. Git ignores the generated file. A running
 * `next dev` shows a changed entry after `pnpm run generate:changelog`.
 *
 * The text of an entry is GitHub Flavored Markdown without HTML and without
 * reference links. An image is a file in `assets/`. A link goes to a file in
 * `assets/`, a path of the app (`/app/…`), an external address (`https://…`)
 * or a tab of the sharing popover (`sharing-popover:grants`,
 * `sharing-popover:runtimes/browser`).
 *
 * Node.js runs this file without a build step. Thus it imports only packages
 * and uses only the TypeScript syntax that Node.js can remove (no enums).
 */
import {
  APP_IDS,
  AppId,
  ChangelogEntryKind,
  isCatalogPermissionString,
} from "@sam-monorepo/domain";
import type { Nodes } from "mdast";
import { access, mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { remark } from "remark";
import remarkGfm from "remark-gfm";
import { visit } from "unist-util-visit";
import { parse as parseYaml } from "yaml";
import * as z from "zod";

export interface ChangelogDirectories {
  readonly entries: string;
  readonly assets: string;
}

const MODULE_DIRECTORY = path.resolve(import.meta.dirname, "..");

const CHANGELOG_DIRECTORIES: ChangelogDirectories = {
  entries: path.join(MODULE_DIRECTORY, "entries"),
  assets: path.join(MODULE_DIRECTORY, "assets"),
};

const INDEX_FILE = path.join(MODULE_DIRECTORY, "generated/changelogEntries.ts");

const ENTRY_FILE_EXTENSION = ".md";

/** Lowercase letters (also umlauts), digits and single hyphens */
const KEY_PATTERN = /^[\p{Ll}\d]+(?:-[\p{Ll}\d]+)*$/u;

const FILE_PATTERN =
  /^---\r?\n(?<header>[\s\S]*?)\r?\n---(?:\r?\n(?<body>[\s\S]*))?$/;

/** An image of an entry is a file in `assets/`, next to `entries/` */
const ASSET_URL_PATTERN =
  /^\.\.\/assets\/(?<fileName>[\w-]+\.(?:png|jpe?g|gif|webp|avif))$/;

const EXTERNAL_URL_PATTERN = /^https?:\/\//;

/** A path of the app, for example `/app/tasks` */
const APP_PATH_PATTERN = /^\/(?!\/)/;

/**
 * A link that opens the sharing popover, for example
 * `sharing-popover:runtimes/browser`. The renderer checks the tab.
 */
const SHARING_POPOVER_URL_PATTERN = /^sharing-popover:[a-z_]+(?:\/[a-z_]+)?$/;

const headerSchema = z.strictObject({
  key: z.string().regex(KEY_PATTERN),
  date: z.iso.date(),
  title: z.string().trim().min(1),
  kind: z.enum(ChangelogEntryKind),
  apps: z
    .array(z.enum(AppId))
    .max(APP_IDS.length)
    .refine(
      (apps) => new Set(apps).size === apps.length,
      "An app is in the list more than once",
    ),
  tracked: z.boolean(),
  requires_permission: z
    .strictObject({ resource: z.string(), action: z.string() })
    .refine(
      ({ resource, action }) =>
        isCatalogPermissionString(`${resource};${action}`),
      "The permission is not in the permission catalog",
    )
    .optional(),
});

type ChangelogEntryHeader = z.output<typeof headerSchema>;

export interface ChangelogEntryFile {
  readonly header: ChangelogEntryHeader;
  /** The text after the header block */
  readonly markdown: string;
  /**
   * The file names of the images in `assets/`, in the order of the text.
   * The images come before the files that only a link opens.
   */
  readonly assetFileNames: readonly string[];
}

class ChangelogEntryError extends Error {}

const markdownProcessor = remark().use(remarkGfm);

const formatIssues = (error: z.ZodError) =>
  error.issues
    .map((issue) => `${issue.path.join(".") || "header"}: ${issue.message}`)
    .join("; ");

const readAssetFileName = async (
  url: string,
  directories: ChangelogDirectories,
) => {
  const fileName = ASSET_URL_PATTERN.exec(url)?.groups?.fileName;
  if (!fileName)
    throw new ChangelogEntryError(
      `"${url}" is not a file in ../assets/, for example ../assets/2026-01-01-name.png`,
    );

  try {
    await access(path.join(directories.assets, fileName));
  } catch {
    throw new ChangelogEntryError(`The image ${url} does not exist`);
  }

  return fileName;
};

const isLinkWithoutFile = (url: string) =>
  EXTERNAL_URL_PATTERN.test(url) ||
  APP_PATH_PATTERN.test(url) ||
  SHARING_POPOVER_URL_PATTERN.test(url);

/** Checks the text and gives the files of the text in `assets/` */
const readAssetFileNames = async (
  markdown: string,
  directories: ChangelogDirectories,
) => {
  const imageUrls: string[] = [];
  const linkUrls: string[] = [];

  visit(markdownProcessor.parse(markdown), (node: Nodes) => {
    switch (node.type) {
      case "image":
        imageUrls.push(node.url);
        break;

      case "link":
        if (!isLinkWithoutFile(node.url)) linkUrls.push(node.url);
        break;

      case "html":
        throw new ChangelogEntryError(
          "The text contains HTML, which the changelog does not show",
        );

      case "definition":
      case "imageReference":
      case "linkReference":
        throw new ChangelogEntryError(
          "The text contains a reference link. Write the address into the link.",
        );
    }
  });

  const fileNames = await Promise.all(
    [...imageUrls, ...linkUrls].map((url) =>
      readAssetFileName(url, directories),
    ),
  );

  return [...new Set(fileNames)];
};

const readEntryFile = async (
  fileName: string,
  directories: ChangelogDirectories,
): Promise<ChangelogEntryFile> => {
  const content = await readFile(path.join(directories.entries, fileName), {
    encoding: "utf8",
  });

  const groups = FILE_PATTERN.exec(content)?.groups;
  if (!groups?.header)
    throw new ChangelogEntryError(
      "The file does not start with a header block between two lines of ---",
    );

  let headerData: unknown;
  try {
    headerData = parseYaml(groups.header);
  } catch (error) {
    throw new ChangelogEntryError(
      `The header block is not valid YAML: ${(error as Error).message}`,
    );
  }

  const parsedHeader = headerSchema.safeParse(headerData);
  if (!parsedHeader.success)
    throw new ChangelogEntryError(formatIssues(parsedHeader.error));

  const header = parsedHeader.data;

  /**
   * The read markers and the system log store the key. The key must not
   * change when somebody renames or copies a file.
   */
  const fileKey = fileName.slice(0, -ENTRY_FILE_EXTENSION.length);
  if (fileKey.normalize("NFC") !== header.key.normalize("NFC"))
    throw new ChangelogEntryError(
      `The key "${header.key}" is not the file name`,
    );

  const markdown = (groups.body ?? "").trim();

  return {
    header: { ...header, key: header.key.normalize("NFC") },
    markdown,
    assetFileNames: await readAssetFileNames(markdown, directories),
  };
};

const compareEntryFiles = (
  first: ChangelogEntryFile,
  second: ChangelogEntryFile,
) =>
  second.header.date.localeCompare(first.header.date, "en") ||
  first.header.key.localeCompare(second.header.key, "en");

/**
 * Reads and checks all entries, the newest first. Throws one error with the
 * problems of all files.
 */
export const readChangelogEntryFiles = async (
  directories: ChangelogDirectories,
) => {
  const fileNames = (await readdir(directories.entries))
    .filter((fileName) => !fileName.startsWith("."))
    .sort();

  const results = await Promise.allSettled(
    fileNames.map(async (fileName) => {
      if (!fileName.endsWith(ENTRY_FILE_EXTENSION))
        throw new ChangelogEntryError(
          `Only files with the extension ${ENTRY_FILE_EXTENSION} belong in entries/`,
        );

      return readEntryFile(fileName, directories);
    }),
  );

  const problems = results.flatMap((result, index) => {
    if (result.status === "fulfilled") return [];
    if (!(result.reason instanceof ChangelogEntryError)) throw result.reason;
    return [`entries/${fileNames[index]}: ${result.reason.message}`];
  });

  if (problems.length > 0)
    throw new Error(
      ["The changelog entries are not valid:", ...problems].join("\n"),
    );

  return results
    .flatMap((result) => (result.status === "fulfilled" ? [result.value] : []))
    .toSorted(compareEntryFiles);
};

const getEnumMemberName = (
  enumObject: Readonly<Record<string, string>>,
  value: string,
) => {
  const memberName = Object.keys(enumObject).find(
    (name) => enumObject[name] === value,
  );
  if (!memberName) throw new Error(`No member of the enum has "${value}"`);
  return memberName;
};

const renderEntry = (
  { header, markdown, assetFileNames }: ChangelogEntryFile,
  imageIdentifiers: ReadonlyMap<string, string>,
) => {
  const apps = header.apps
    .map((appId) => `AppId.${getEnumMemberName(AppId, appId)}`)
    .join(", ");

  const images = assetFileNames
    .map(
      (fileName) =>
        `{ path: ${JSON.stringify(`../assets/${fileName}`)}, image: ${imageIdentifiers.get(fileName)} }`,
    )
    .join(", ");

  const lines = [
    `key: ${JSON.stringify(header.key)},`,
    `date: ${JSON.stringify(header.date)},`,
    `title: ${JSON.stringify(header.title)},`,
    `kind: ChangelogEntryKind.${getEnumMemberName(ChangelogEntryKind, header.kind)},`,
    `apps: [${apps}],`,
    `isTracked: ${header.tracked},`,
    header.requires_permission &&
      `requiresPermission: ${JSON.stringify(header.requires_permission)},`,
    `markdown: ${JSON.stringify(markdown)},`,
    `images: [${images}],`,
  ];

  return `  {\n${lines
    .filter(Boolean)
    .map((line) => `    ${line}`)
    .join("\n")}\n  },`;
};

/** The TypeScript module with the entries */
export const renderChangelogIndex = (
  entryFiles: readonly ChangelogEntryFile[],
) => {
  const assetFileNames = [
    ...new Set(entryFiles.flatMap((entryFile) => entryFile.assetFileNames)),
  ].sort();
  const imageIdentifiers = new Map(
    assetFileNames.map((fileName, index) => [fileName, `image${index}`]),
  );

  return [
    "// Generated from the files in entries/ by scripts/generateChangelogIndex.mts. Do not change this file.",
    'import { AppId, ChangelogEntryKind } from "@sam-monorepo/domain";',
    'import type { ChangelogEntry } from "../types";',
    ...assetFileNames.map(
      (fileName) =>
        `import ${imageIdentifiers.get(fileName)} from "../assets/${fileName}";`,
    ),
    "",
    "export const CHANGELOG_ENTRIES: readonly ChangelogEntry[] = [",
    ...entryFiles.map((entryFile) => renderEntry(entryFile, imageIdentifiers)),
    "];",
    "",
  ].join("\n");
};

const writeChangelogIndex = async () => {
  const content = renderChangelogIndex(
    await readChangelogEntryFiles(CHANGELOG_DIRECTORIES),
  );

  // An unchanged file does not start a new compilation of `next dev`
  const previousContent = await readFile(INDEX_FILE, {
    encoding: "utf8",
  }).catch(() => null);
  if (content === previousContent) return;

  await mkdir(path.dirname(INDEX_FILE), { recursive: true });
  await writeFile(INDEX_FILE, content);
};

if (import.meta.main) {
  try {
    await writeChangelogIndex();
  } catch (error) {
    console.error((error as Error).message);
    process.exitCode = 1;
  }
}
