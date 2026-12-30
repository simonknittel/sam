import { getLoginContext } from "@/modules/oauth/utils/getLoginContext";
import { tokenEndpointResponse } from "@/modules/oauth/utils/responses";
import {
  parseTokenEndpointInput,
  readTokenEndpointForm,
  toTokenEndpointErrorResponse,
} from "@/modules/oauth/utils/tokenEndpoint";
import { revokeToken, revokeTokenInputSchema } from "@sam-monorepo/application";

/**
 * RFC 7009: `200` also for an unknown token. Public by design: the client is a
 * public client, and the possession of a token is the proof. No kill switch: a
 * revocation can only remove access.
 */
export const POST = async (request: Request) => {
  try {
    await revokeToken(
      getLoginContext(),
      parseTokenEndpointInput(
        revokeTokenInputSchema,
        await readTokenEndpointForm(request),
      ),
    );

    return tokenEndpointResponse(null);
  } catch (error) {
    return toTokenEndpointErrorResponse(error, "revoke");
  }
};
