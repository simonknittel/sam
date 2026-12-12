import { getRequestActor } from "@/modules/application";
import { requireAuthenticationPage } from "@/modules/auth/server";
import { log } from "@/modules/logging";
import type { AppId } from "@sam-monorepo/domain";
import { forbidden } from "next/navigation";
import { INTEGRATED_APPS } from "./INTEGRATED_APPS";
import { getPageAccessRule, isAllowedByRule } from "./resolveApps";

/**
 * The gate of each page of an integrated app: the gate of `/app` and the
 * access rule of the app in `INTEGRATED_APPS`, or the rule of its page rule.
 * The page checks its own items and tabs after it.
 */
export const authorizeAppPage = async (appId: AppId, requestPath: string) => {
  const authentication = await requireAuthenticationPage(requestPath);

  const rule = getPageAccessRule(INTEGRATED_APPS[appId], requestPath);
  if (!(await isAllowedByRule(rule, await getRequestActor()))) {
    log.info("Forbidden request to page", {
      requestPath,
      userId: authentication.session.user.id,
      reason: "Insufficient permissions",
    });

    forbidden();
  }

  return authentication;
};
