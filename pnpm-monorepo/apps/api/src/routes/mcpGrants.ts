import {
  listOwnGrantsRoute,
  renameOwnGrantRoute,
  revokeOwnGrantRoute,
  setOwnGrantAdminModeRoute,
  setOwnGrantToolGroupRoute,
  setOwnGrantToolRoute,
} from "@sam-monorepo/api-contract/routes";
import {
  ForbiddenError,
  listOwnGrants,
  NotFoundError,
  renameOwnGrant,
  revokeOwnGrant,
  saveSetting,
  setOwnGrantAdminMode,
  type ApplicationContext,
} from "@sam-monorepo/application";
import { getSettingFamilyKey, SettingFamily } from "@sam-monorepo/domain";
import {
  isCatalogToolName,
  isToolGroup,
  listGrantToolGroups,
} from "@sam-monorepo/mcp";
import type { RegisterRoute } from "../registerRoute.js";

export const registerMcpGrantRoutes = (
  registerRoute: RegisterRoute,
  context: ApplicationContext,
) => {
  registerRoute(listOwnGrantsRoute, async (actor) => ({
    grants: await listOwnGrants(context, actor),
    toolGroups: listGrantToolGroups(actor, false),
    adminModeToolGroups: listGrantToolGroups(actor, true),
  }));

  registerRoute(renameOwnGrantRoute, async (actor, { params, body }) => {
    await renameOwnGrant(context, actor, { ...params, ...body });
    return {};
  });

  registerRoute(revokeOwnGrantRoute, async (actor, { params }) => {
    await revokeOwnGrant(context, actor, params);
    return {};
  });

  registerRoute(setOwnGrantAdminModeRoute, async (actor, { params, body }) => {
    // The app shows the switch only in admin mode. The use case checks only
    // the role of the user.
    if (!actor.adminMode) throw new ForbiddenError("Admin mode is not active");

    await setOwnGrantAdminMode(context, actor, { ...params, ...body });
    return {};
  });

  registerRoute(
    setOwnGrantToolRoute,
    async (actor, { params: { grant_id, tool_name }, body: { enabled } }) => {
      // The registry of the settings does not know the tools
      if (!isCatalogToolName(tool_name))
        throw new NotFoundError("The tool does not exist");

      await saveSetting(context, actor, {
        key: getSettingFamilyKey(SettingFamily.McpTool, tool_name),
        value: enabled,
        oauth_grant_id: grant_id,
      });
      return {};
    },
  );

  registerRoute(
    setOwnGrantToolGroupRoute,
    async (actor, { params: { grant_id, tool_group }, body: { enabled } }) => {
      if (!isToolGroup(tool_group))
        throw new NotFoundError("The tool group does not exist");

      await saveSetting(context, actor, {
        key: getSettingFamilyKey(SettingFamily.McpToolGroup, tool_group),
        value: enabled,
        oauth_grant_id: grant_id,
      });
      return {};
    },
  );
};
