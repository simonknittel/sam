import * as z from "zod";
import {
  mcpToolGroupSchema,
  ownGrantSchema,
  renameOwnGrantInputSchema,
  revokeOwnGrantInputSchema,
  setOwnGrantAdminModeInputSchema,
  setOwnGrantToolGroupInputSchema,
  setOwnGrantToolInputSchema,
} from "../mcpSettings/ownGrantSchemas.js";
import { ApiSurface, defineRoute, HttpMethod } from "./apiRoute.js";

const TAG = "MCP clients";

/** The caller reads the list again after a change */
const emptyResponseSchema = z.object({});

export const listOwnGrantsRoute = defineRoute({
  operationId: "list_own_mcp_grants",
  surface: ApiSurface.FirstParty,
  method: HttpMethod.Get,
  path: "/mcp-grants",
  tag: TAG,
  summary: "List the connected MCP clients of the user",
  response: z.object({
    grants: z.array(ownGrantSchema),
    /**
     * The tools of a client without and with admin mode. Not a field of each
     * grant: the lists are long.
     */
    toolGroups: z.array(mcpToolGroupSchema),
    adminModeToolGroups: z.array(mcpToolGroupSchema),
  }),
});

export const renameOwnGrantRoute = defineRoute({
  operationId: "rename_own_mcp_grant",
  surface: ApiSurface.FirstParty,
  method: HttpMethod.Patch,
  path: "/mcp-grants/:grant_id",
  tag: TAG,
  summary: "Give an own name to a connected MCP client",
  params: renameOwnGrantInputSchema.pick({ grant_id: true }),
  body: renameOwnGrantInputSchema.omit({ grant_id: true }),
  response: emptyResponseSchema,
});

export const revokeOwnGrantRoute = defineRoute({
  operationId: "revoke_own_mcp_grant",
  surface: ApiSurface.FirstParty,
  method: HttpMethod.Delete,
  path: "/mcp-grants/:grant_id",
  tag: TAG,
  summary: "Disconnect an MCP client",
  params: revokeOwnGrantInputSchema,
  response: emptyResponseSchema,
});

export const setOwnGrantAdminModeRoute = defineRoute({
  operationId: "set_own_mcp_grant_admin_mode",
  surface: ApiSurface.FirstParty,
  method: HttpMethod.Patch,
  path: "/mcp-grants/:grant_id/admin-mode",
  tag: TAG,
  summary: "Enable or disable the admin mode of a connected MCP client",
  params: setOwnGrantAdminModeInputSchema.pick({ grant_id: true }),
  body: setOwnGrantAdminModeInputSchema.omit({ grant_id: true }),
  response: emptyResponseSchema,
});

export const setOwnGrantToolRoute = defineRoute({
  operationId: "set_own_mcp_grant_tool",
  surface: ApiSurface.FirstParty,
  method: HttpMethod.Patch,
  path: "/mcp-grants/:grant_id/tools/:tool_name",
  tag: TAG,
  summary: "Enable or disable a tool for a connected MCP client",
  params: setOwnGrantToolInputSchema.omit({ enabled: true }),
  body: setOwnGrantToolInputSchema.pick({ enabled: true }),
  response: emptyResponseSchema,
});

export const setOwnGrantToolGroupRoute = defineRoute({
  operationId: "set_own_mcp_grant_tool_group",
  surface: ApiSurface.FirstParty,
  method: HttpMethod.Patch,
  path: "/mcp-grants/:grant_id/tool-groups/:tool_group",
  tag: TAG,
  summary: "Enable or disable a group of tools for a connected MCP client",
  params: setOwnGrantToolGroupInputSchema.omit({ enabled: true }),
  body: setOwnGrantToolGroupInputSchema.pick({ enabled: true }),
  response: emptyResponseSchema,
});
