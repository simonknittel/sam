import type { Link, PhrasingContent, Root } from "mdast";
import { remark } from "remark";
import remarkGfm from "remark-gfm";
import { visit } from "unist-util-visit";
import type { ChangelogEntry } from "../types";
import { isSharingPopoverUrl } from "./sharingPopoverUrl";

const processor = remark()
  .use(remarkGfm)
  // The style of Prettier, which formats the entry files
  .data("settings", { bullet: "-", emphasis: "_" });

/** Only the app can open the sharing popover */
const unwrapSharingPopoverLinks = (tree: Root) => {
  visit(tree, "link", (node: Link, index, parent) => {
    if (!parent || index === undefined || !isSharingPopoverUrl(node.url))
      return;

    (parent.children as PhrasingContent[]).splice(index, 1, ...node.children);
    return index;
  });
};

/**
 * The text of a changelog entry for the readers outside the app (the MCP
 * clients): the links and the images get absolute addresses, and a link to
 * the sharing popover becomes its label.
 */
export const resolveChangelogMarkdown = (
  { markdown, images }: Pick<ChangelogEntry, "markdown" | "images">,
  baseUrl: URL,
) => {
  const tree = processor.parse(markdown);

  unwrapSharingPopoverLinks(tree);

  visit(tree, ["link", "image"], (node) => {
    if (node.type !== "link" && node.type !== "image") return;

    const image = images.find((reference) => reference.path === node.url);
    node.url = new URL(image?.image.src ?? node.url, baseUrl).href;
  });

  return processor.stringify(tree).trim();
};
