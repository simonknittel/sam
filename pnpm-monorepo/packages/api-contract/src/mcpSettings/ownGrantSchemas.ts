import {
  MAXIMUM_MCP_TOOL_NAME_LENGTH,
  MCP_TOOL_NAME_PATTERN,
  OAUTH_GRANT_CUSTOM_NAME_MAXIMUM_LENGTH,
} from "@sam-monorepo/domain";
import * as z from "zod";
import { dateCodec } from "../dateTime.js";
import { idSchema } from "../pagination.js";

/**
 * Does not make sure that the tool exists: the catalog of the tools is in the
 * MCP package. The host checks the name with `isCatalogToolName()`.
 */
export const mcpToolNameSchema = z
  .string()
  .max(MAXIMUM_MCP_TOOL_NAME_LENGTH)
  .regex(MCP_TOOL_NAME_PATTERN);

/**
 * Does not make sure that the group exists. The host checks it with
 * `isToolGroup()`.
 */
const mcpToolGroupIdSchema = mcpToolNameSchema;

/** An empty name removes the own name: the list then shows the client name */
export const grantCustomNameSchema = z
  .string()
  .trim()
  .max(OAUTH_GRANT_CUSTOM_NAME_MAXIMUM_LENGTH);

export const renameOwnGrantInputSchema = z.object({
  grant_id: idSchema,
  custom_name: grantCustomNameSchema,
});

export const revokeOwnGrantInputSchema = z.object({
  grant_id: idSchema,
});

export const setOwnGrantAdminModeInputSchema = z.object({
  grant_id: idSchema,
  enabled: z.boolean(),
});

export const setOwnGrantToolInputSchema = z.object({
  grant_id: idSchema,
  tool_name: mcpToolNameSchema,
  enabled: z.boolean(),
});

export const setOwnGrantToolGroupInputSchema = z.object({
  grant_id: idSchema,
  tool_group: mcpToolGroupIdSchema,
  enabled: z.boolean(),
});

/** A connected client of the MCP server */
export const ownGrantSchema = z.object({
  id: z.string(),
  clientId: z.string(),
  /**
   * The only trusted identity of the client. The consent page shows the same
   * value.
   */
  clientHost: z.string(),
  clientName: z.string(),
  customName: z.string().nullable(),
  redirectHost: z.string(),
  userAgent: z.string().nullable(),
  createdAt: dateCodec,
  lastUsedAt: dateCodec.nullable(),
  /** See `createGrantActor()` of the application package */
  adminModeEnabledAt: dateCodec.nullable(),
  disabledToolNames: z.array(z.string()),
  /** All tools of these groups are off, also those that a group gets later */
  disabledToolGroups: z.array(z.string()),
});

export type OwnGrant = z.output<typeof ownGrantSchema>;

/** The tools of one app or area, as the app KI-Agenten shows them */
export const mcpToolGroupSchema = z.object({
  /** Identifies the group */
  group: z.string(),
  /** German */
  title: z.string(),
  tools: z.array(
    z.object({
      name: z.string(),
      title: z.string(),
      description: z.string(),
    }),
  ),
});

export type McpToolGroup = z.output<typeof mcpToolGroupSchema>;
