import { MarkdownLink } from "@/modules/common/components/MarkdownLink";
import { MarkdownRenderer } from "@/modules/common/components/MarkdownRenderer";
import { SharingPopoverLink } from "@/modules/remote-control-program/components/sharing-popover/SharingPopoverLink";
import { defaultUrlTransform, type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ChangelogEntry } from "../types";
import {
  isSharingPopoverUrl,
  parseSharingPopoverUrl,
} from "../utils/sharingPopoverUrl";
import { ChangelogImage } from "./ChangelogImage";

const REMARK_PLUGINS = [remarkGfm];

const LINK_CLASS_NAME =
  "text-interaction-500 hover:underline focus-visible:underline active:text-interaction-300";

/** The default empties the addresses of the sharing popover */
const transformUrl = (url: string) =>
  isSharingPopoverUrl(url) ? url : defaultUrlTransform(url);

const createComponents = (
  { images }: Pick<ChangelogEntry, "images">,
  hasFirstImageOfPage: boolean,
): Components => {
  const findImage = (url: unknown) =>
    images.find((reference) => reference.path === url)?.image;

  return {
    a: ({ href, children }) => {
      if (href && isSharingPopoverUrl(href)) {
        const location = parseSharingPopoverUrl(href);
        if (!location) return children;

        return (
          <SharingPopoverLink location={location}>
            {children}
          </SharingPopoverLink>
        );
      }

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
        <ChangelogImage
          src={image}
          alt={alt}
          isAboveTheFold={hasFirstImageOfPage && src === images[0]?.path}
        />
      );
    },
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
  /** The first image of the entry loads at once: it is likely above the fold */
  readonly hasFirstImageOfPage?: boolean;
}

/**
 * The text of a changelog entry. An image link opens the image in full size,
 * a link with the scheme of the sharing popover opens the popover.
 */
export const ChangelogEntryText = ({
  entry,
  hasFirstImageOfPage = false,
}: Props) => {
  return (
    <MarkdownRenderer
      className="flex flex-col gap-2"
      remarkPlugins={REMARK_PLUGINS}
      components={createComponents(entry, hasFirstImageOfPage)}
      urlTransform={transformUrl}
      hasTypography={false}
    >
      {entry.markdown}
    </MarkdownRenderer>
  );
};
