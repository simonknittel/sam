import type { Nodes, Parents, RootContent } from "mdast";
import { remark } from "remark";
import remarkGfm from "remark-gfm";
import { isSharingPopoverUrl } from "./sharingPopoverUrl.js";

const processor = remark()
  .use(remarkGfm)
  // The style of Prettier, which formats the entry files
  .data("settings", { bullet: "-", emphasis: "_" });

/** These elements have no use without content */
const REMOVABLE_WHEN_EMPTY: ReadonlySet<Nodes["type"]> = new Set([
  "blockquote",
  "delete",
  "emphasis",
  "heading",
  "link",
  "list",
  "listItem",
  "paragraph",
  "strong",
]);

const isBlank = (node: RootContent): boolean =>
  node.type === "break" ||
  (node.type === "text" && node.value.trim() === "") ||
  (REMOVABLE_WHEN_EMPTY.has(node.type) &&
    "children" in node &&
    node.children.every(isBlank));

/** Only the app has the sharing popover and the addresses of the files */
const isOnlyInApp = (url: string) =>
  isSharingPopoverUrl(url) || url.startsWith("../assets/");

const resolveChildren = (parent: Parents, baseUrl: URL) => {
  const children = (parent.children as RootContent[]).flatMap(
    (child): RootContent[] => {
      if (child.type === "image") return [];

      if ("children" in child) resolveChildren(child, baseUrl);

      if (child.type === "link") {
        if (isOnlyInApp(child.url)) return child.children;
        child.url = new URL(child.url, baseUrl).href;
      }

      // A removed image can leave an element without content
      return REMOVABLE_WHEN_EMPTY.has(child.type) && isBlank(child)
        ? []
        : [child];
    },
  );

  parent.children = children;
};

/**
 * The text of a changelog entry for the readers outside of the app (AI
 * clients). Only the build of Next.js knows the public address of an image,
 * and the images have no alternative text: thus the text has no images. A link
 * to a file in `assets/` or to the sharing popover becomes its label. The
 * other links get absolute addresses.
 */
export const resolveChangelogMarkdown = (markdown: string, baseUrl: URL) => {
  const tree = processor.parse(markdown);

  resolveChildren(tree, baseUrl);

  return processor.stringify(tree).trim();
};
