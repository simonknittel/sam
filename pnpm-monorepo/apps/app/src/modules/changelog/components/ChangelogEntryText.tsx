import { MarkdownLink } from "@/modules/common/components/MarkdownLink";
import { SharingPopoverLink } from "@/modules/remote-control-program/components/sharing-popover/SharingPopoverLink";
import ReactMarkdown, {
  defaultUrlTransform,
  type Components,
} from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ChangelogEntry } from "../types";
import { findSharingPopoverLocation } from "../utils/sharingPopoverUrl";
import { ChangelogImage } from "./ChangelogImage";

const REMARK_PLUGINS = [remarkGfm];

const LINK_CLASS_NAME =
  "text-interaction-500 hover:underline focus-visible:underline active:text-interaction-300";

/** The default empties the addresses of the sharing popover */
const transformUrl = (url: string) =>
  findSharingPopoverLocation(url) ? url : defaultUrlTransform(url);

const createComponents = (
  { images }: Pick<ChangelogEntry, "images">,
  isAboveTheFold: boolean,
): Components => {
  const findImage = (url: unknown) =>
    images.find((reference) => reference.path === url)?.image;

  return {
    a: ({ href = "", children }) => {
      const location = findSharingPopoverLocation(href);
      if (location)
        return (
          <SharingPopoverLink location={location}>
            {children}
          </SharingPopoverLink>
        );

      return (
        <MarkdownLink
          href={findImage(href)?.src ?? href}
          className={LINK_CLASS_NAME}
        >
          {children}
        </MarkdownLink>
      );
    },
    img: ({ src, alt = "" }) => {
      const image = findImage(src);
      if (!image) return null;

      return (
        <ChangelogImage src={image} alt={alt} isAboveTheFold={isAboveTheFold} />
      );
    },
    blockquote: ({ children }) => (
      <blockquote className="mt-2 flex flex-col gap-2 border-l-2 border-neutral-700 pl-4 text-sm text-neutral-400">
        {children}
      </blockquote>
    ),
    ol: ({ children }) => (
      <ol className="flex list-decimal flex-col gap-1 pl-5">{children}</ol>
    ),
    ul: ({ children }) => (
      <ul className="flex list-disc flex-col gap-1 pl-5">{children}</ul>
    ),
  };
};

interface Props {
  readonly entry: Pick<ChangelogEntry, "markdown" | "images">;
  /** The images of the entry load at once */
  readonly isAboveTheFold: boolean;
}

/**
 * The text of a changelog entry. A link to a file in `assets/` opens the file,
 * a link to a tab of the sharing popover opens the popover.
 */
export const ChangelogEntryText = ({ entry, isAboveTheFold }: Props) => {
  return (
    <div className="flex flex-col gap-2">
      <ReactMarkdown
        remarkPlugins={REMARK_PLUGINS}
        components={createComponents(entry, isAboveTheFold)}
        urlTransform={transformUrl}
      >
        {entry.markdown}
      </ReactMarkdown>
    </div>
  );
};
