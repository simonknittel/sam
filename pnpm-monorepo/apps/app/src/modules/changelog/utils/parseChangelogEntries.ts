import {
  APP_IDS,
  AppId,
  ChangelogEntryKind,
  isCatalogPermissionString,
  type PermissionSet,
} from "@sam-monorepo/domain";
import type { StaticImageData } from "next/image";
import { parse as parseYaml } from "yaml";
import * as z from "zod";
import type { ChangelogEntry } from "../types";

/** For example `./2026-12-06-task-completions.md` */
const FILE_PATH_PATTERN = /^\.\/(?<fileKey>[^/]+)\.md$/;

const FILE_PATTERN =
  /^---\r?\n(?<header>[\s\S]*?)\r?\n---(?:\r?\n(?<body>[\s\S]*))?$/;

/** Lowercase letters (also umlauts), digits and single hyphens */
const KEY_PATTERN = /^[\p{Ll}\d]+(?:-[\p{Ll}\d]+)*$/u;

/**
 * The address of an image or of a link to a file in `assets/`, for example
 * `](../assets/x.png)`. A Markdown parser needs too much time for all entries
 * at each start of the server. The test of the entries makes sure that the
 * parser finds the same files.
 */
const ASSET_ADDRESS_PATTERN = /\]\((?<path>\.\.\/assets\/[^\s)]+)/g;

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

class ChangelogEntryError extends Error {}

const formatIssues = (error: z.ZodError) =>
  error.issues
    .map((issue) => `${issue.path.join(".") || "header"}: ${issue.message}`)
    .join("; ");

const parseHeader = (header: string) => {
  let data: unknown;
  try {
    data = parseYaml(header);
  } catch (error) {
    throw new ChangelogEntryError(
      `The header block is not valid YAML: ${(error as Error).message}`,
    );
  }

  const parsedHeader = headerSchema.safeParse(data);
  if (!parsedHeader.success)
    throw new ChangelogEntryError(formatIssues(parsedHeader.error));

  return parsedHeader.data;
};

const findImages = (
  markdown: string,
  assets: Readonly<Record<string, StaticImageData>>,
) => {
  const paths = new Set(
    Array.from(
      markdown.matchAll(ASSET_ADDRESS_PATTERN),
      (match) => match.groups!.path,
    ),
  );

  return Array.from(paths, (path) => {
    const image = assets[path];
    if (!image)
      throw new ChangelogEntryError(`The image ${path} does not exist`);

    return { path, image };
  });
};

const parseEntry = (
  filePath: string,
  content: string,
  assets: Readonly<Record<string, StaticImageData>>,
): ChangelogEntry => {
  const fileKey = FILE_PATH_PATTERN.exec(filePath)?.groups?.fileKey;
  if (!fileKey)
    throw new ChangelogEntryError(
      "Only files with the extension .md belong in entries/",
    );

  const groups = FILE_PATTERN.exec(content)?.groups;
  if (!groups?.header)
    throw new ChangelogEntryError(
      "The file does not start with a header block between two lines of ---",
    );

  const header = parseHeader(groups.header);

  /**
   * The read markers and the system log store the key. The key must not
   * change when somebody renames or copies a file.
   */
  const key = header.key.normalize("NFC");
  if (fileKey.normalize("NFC") !== key)
    throw new ChangelogEntryError(
      `The key "${header.key}" is not the file name`,
    );

  const markdown = (groups.body ?? "").trim();

  return {
    key,
    date: header.date,
    title: header.title,
    kind: header.kind,
    apps: header.apps,
    isTracked: header.tracked,
    requiresPermission: header.requires_permission && {
      resource: header.requires_permission
        .resource as PermissionSet["resource"],
      action: header.requires_permission.action as PermissionSet["operation"],
    },
    markdown,
    images: findImages(markdown, assets),
  };
};

const compareEntries = (first: ChangelogEntry, second: ChangelogEntry) =>
  second.date.localeCompare(first.date, "en") ||
  first.key.localeCompare(second.key, "en");

/**
 * Checks the header blocks and the images of the entries and gives the
 * entries, the newest first. Throws one error with the problems of all files.
 *
 * @param entryFiles The text of each file in `entries/`, by its path relative
 * to `entries/`
 * @param assets The images in `assets/`, by their path relative to `entries/`
 */
export const parseChangelogEntries = (
  entryFiles: Readonly<Record<string, string>>,
  assets: Readonly<Record<string, StaticImageData>>,
): readonly ChangelogEntry[] => {
  const entries: ChangelogEntry[] = [];
  const problems: string[] = [];

  for (const [filePath, content] of Object.entries(entryFiles)) {
    try {
      entries.push(parseEntry(filePath, content, assets));
    } catch (error) {
      if (!(error instanceof ChangelogEntryError)) throw error;
      problems.push(`entries/${filePath.slice(2)}: ${error.message}`);
    }
  }

  if (problems.length > 0)
    throw new Error(
      ["The changelog entries are not valid:", ...problems].join("\n"),
    );

  return entries.toSorted(compareEntries);
};
