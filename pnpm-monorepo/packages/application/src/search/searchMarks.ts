import { SEARCH_MARK_END, SEARCH_MARK_START } from "@sam-monorepo/domain";

/** For the MCP tools: Markdown instead of the control characters */
export const toMarkdownMarks = (text: string) =>
  text.replaceAll(SEARCH_MARK_START, "**").replaceAll(SEARCH_MARK_END, "**");
