import clsx from "clsx";
import ReactMarkdown, { type Options } from "react-markdown";
import { MarkdownLink } from "./MarkdownLink";

interface Props {
  readonly className?: string;
  readonly children: string;
  readonly remarkPlugins: Options["remarkPlugins"];
}

export const MarkdownRenderer = ({
  className,
  children,
  remarkPlugins,
}: Props) => {
  return (
    <div
      className={clsx("prose max-w-none wrap-anywhere prose-invert", className)}
    >
      <ReactMarkdown
        remarkPlugins={remarkPlugins}
        components={{ a: MarkdownLink }}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
};
