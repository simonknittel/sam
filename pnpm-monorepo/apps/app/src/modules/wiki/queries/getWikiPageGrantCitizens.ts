import {
  getApplicationContext,
  throwApplicationErrorForPage,
} from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import {
  findWikiPageGrantCitizens,
  type WikiContext,
} from "@sam-monorepo/application";
import { cache } from "react";

/** Only for the managers of the page */
export const getWikiPageGrantCitizens = cache(
  withTrace(
    "getWikiPageGrantCitizens",
    async (scope: WikiContext, pageId: string) => {
      try {
        return await findWikiPageGrantCitizens(
          getApplicationContext(),
          scope,
          pageId,
        );
      } catch (error) {
        return throwApplicationErrorForPage(error);
      }
    },
  ),
);
