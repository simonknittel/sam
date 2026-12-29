import {
  ownDesktopCompanionSignInsSchema,
  revokeOwnDesktopCompanionSignInInputSchema,
  revokeOwnDesktopCompanionSignInOutputSchema,
} from "../remoteControlProgram/desktopCompanionSignInSchemas.js";
import { ApiSurface, defineRoute, HttpMethod } from "./apiRoute.js";

const TAG = "Desktop companion";

export const listOwnDesktopCompanionSignInsRoute = defineRoute({
  operationId: "list_own_desktop_companion_sign_ins",
  surface: ApiSurface.FirstParty,
  method: HttpMethod.Get,
  path: "/desktop-companion-sign-ins",
  tag: TAG,
  summary: "List the sign-ins of the desktop companion of the user",
  response: ownDesktopCompanionSignInsSchema,
});

export const revokeOwnDesktopCompanionSignInRoute = defineRoute({
  operationId: "revoke_own_desktop_companion_sign_in",
  surface: ApiSurface.FirstParty,
  method: HttpMethod.Delete,
  path: "/desktop-companion-sign-ins/:grant_id",
  tag: TAG,
  summary: "End a sign-in of the desktop companion",
  params: revokeOwnDesktopCompanionSignInInputSchema,
  response: revokeOwnDesktopCompanionSignInOutputSchema,
});
