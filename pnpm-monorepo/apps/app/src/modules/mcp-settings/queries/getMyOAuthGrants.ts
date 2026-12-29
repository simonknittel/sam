import { getRequestApiClient } from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { listOwnGrantsRoute } from "@sam-monorepo/api-contract/routes";
import { cache } from "react";

export const getMyOAuthGrants = cache(
  withTrace("getMyOAuthGrants", async () => {
    const api = await getRequestApiClient();

    return api.request(listOwnGrantsRoute, {});
  }),
);
