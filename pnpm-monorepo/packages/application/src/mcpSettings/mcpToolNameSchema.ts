import {
  MAXIMUM_MCP_TOOL_NAME_LENGTH,
  MCP_TOOL_NAME_PATTERN,
} from "@sam-monorepo/domain";
import * as z from "zod";

/**
 * Does not make sure that the tool exists: the catalog of the tools is in the
 * MCP package. The host checks the name with `isCatalogToolName()`.
 */
export const mcpToolNameSchema = z
  .string()
  .max(MAXIMUM_MCP_TOOL_NAME_LENGTH)
  .regex(MCP_TOOL_NAME_PATTERN);
