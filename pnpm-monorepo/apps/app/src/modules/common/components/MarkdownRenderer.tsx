import clsx from "clsx";
import ReactMarkdown, {
  type Components,
  type Options,
  type UrlTransform,
} from "react-markdown";
import { MarkdownLink } from "./MarkdownLink";

interface Props {
  readonly className?: string;
  readonly children: string;
  readonly remarkPlugins: Options["remarkPlugins"];
  /** Replace the default components, for example the link component */
  readonly components?: Components;
  /** The default empties each address of a scheme that it does not trust */
  readonly urlTransform?: UrlTransform;
  /**
   * The styles of the typography plugin (`prose`). Turn them off when the
   * components style the elements themselves.
   */
  readonly hasTypography?: boolean;
}

export const MarkdownRenderer = ({
  className,
  children,
  remarkPlugins,
  components,
  urlTransform,
  hasTypography = true,
}: Props) => {
  return (
    <div
      className={clsx(
        { "prose max-w-none wrap-anywhere prose-invert": hasTypography },
        className,
      )}
    >
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        components={{ a: MarkdownLink, ...components }}
        urlTransform={urlTransform}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
};
