import type { ComponentProps } from "react";
import type { ExtraProps } from "react-markdown";
import { isInternalHref } from "../utils/isInternalHref";
import { Link } from "./Link";

type Props = ComponentProps<"a"> & ExtraProps;

/**
 * A link of a Markdown text: the router opens a page of the app, a new tab
 * opens an address of a different origin
 */
export const MarkdownLink = (props: Props) => {
  // `node` is the syntax tree of the element, not an attribute
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { href, node, children, ...attributes } = props;

  /**
   * `react-markdown` empties the address of a scheme that it does not trust.
   * The label stays as text, so that no content is lost.
   */
  if (!href) return <>{children}</>;

  if (isInternalHref(href))
    return (
      <Link href={href} {...attributes}>
        {children}
      </Link>
    );

  return (
    <a href={href} target="_blank" rel="noreferrer" {...attributes}>
      {children}
    </a>
  );
};
