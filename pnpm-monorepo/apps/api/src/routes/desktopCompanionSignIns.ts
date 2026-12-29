import {
  listOwnDesktopCompanionSignInsRoute,
  revokeOwnDesktopCompanionSignInRoute,
} from "@sam-monorepo/api-contract/routes";
import {
  listOwnDesktopCompanionSignIns,
  revokeOwnDesktopCompanionSignIn,
  type ApplicationContext,
} from "@sam-monorepo/application";
import type { RegisterRoute } from "../registerRoute.js";

export const registerDesktopCompanionSignInRoutes = (
  registerRoute: RegisterRoute,
  context: ApplicationContext,
) => {
  registerRoute(listOwnDesktopCompanionSignInsRoute, (actor) =>
    listOwnDesktopCompanionSignIns(context, actor),
  );

  registerRoute(revokeOwnDesktopCompanionSignInRoute, (actor, { params }) =>
    revokeOwnDesktopCompanionSignIn(context, actor, params),
  );
};
