import { isInternalHref } from "@/modules/common/utils/isInternalHref";
import type { Nodes } from "mdast";
import { remark } from "remark";
import remarkGfm from "remark-gfm";
import { visit } from "unist-util-visit";
import { describe, expect, test } from "vitest";
import { CHANGELOG_ENTRIES } from "./changelogEntries";
import type { ChangelogEntry } from "./types";
import { findSharingPopoverLocation } from "./utils/sharingPopoverUrl";

const processor = remark().use(remarkGfm);

const EXTERNAL_URL_PATTERN = /^https?:\/\//;

const isAllowedLinkTarget = (url: string) =>
  EXTERNAL_URL_PATTERN.test(url) ||
  (url.startsWith("/") && isInternalHref(url)) ||
  findSharingPopoverLocation(url) !== undefined;

/**
 * The text is GitHub Flavored Markdown without HTML and without reference
 * links. An image is a file in `assets/`. A link goes to a file in `assets/`,
 * a path of the app, an external address or a tab of the sharing popover.
 */
const findProblems = ({
  markdown,
  images,
}: Pick<ChangelogEntry, "markdown" | "images">) => {
  const problems: string[] = [];
  const assetPaths = new Set<string>();
  const isAsset = (url: string) => images.some(({ path }) => path === url);

  visit(processor.parse(markdown), (node: Nodes) => {
    switch (node.type) {
      case "html":
        problems.push("HTML, which the changelog does not show");
        break;

      case "definition":
      case "imageReference":
      case "linkReference":
        problems.push("a reference link: write the address into the link");
        break;

      case "image":
        if (isAsset(node.url)) assetPaths.add(node.url);
        else problems.push(`the image ${node.url} is not a file in ../assets/`);
        break;

      case "link":
        if (isAsset(node.url)) assetPaths.add(node.url);
        else if (!isAllowedLinkTarget(node.url))
          problems.push(`the link target ${node.url} is not allowed`);
        break;
    }
  });

  // `parseChangelogEntries` finds the files with a pattern, not with a parser
  const imagePaths = images.map(({ path }) => path).join(", ");
  if ([...assetPaths].join(", ") !== imagePaths)
    problems.push(`the parser finds other files than ${imagePaths}`);

  return problems;
};

describe("the text of the changelog entries", () => {
  test("has only the elements and the link targets that the changelog shows", () => {
    const problems = CHANGELOG_ENTRIES.flatMap((entry) =>
      findProblems(entry).map((problem) => `${entry.key}: ${problem}`),
    );

    expect(problems).toEqual([]);
  });

  test.each([
    ["HTML", "Ein <b>fetter</b> Text."],
    ["a javascript: link", "[Öffnen](javascript:alert(1))"],
    ["a link to a different host", "[Öffnen](/\\evil.example)"],
  ])("rejects %s", (_, markdown) => {
    expect(findProblems({ markdown, images: [] })).not.toEqual([]);
  });
});
