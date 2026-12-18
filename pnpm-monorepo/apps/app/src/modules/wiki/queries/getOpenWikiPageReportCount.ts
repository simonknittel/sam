import {
  getApplicationContext,
  getRequestActor,
  throwApplicationErrorForPage,
} from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { countOpenWikiPageReports } from "@sam-monorepo/application";
import { cache } from "react";

export const getOpenWikiPageReportCount = cache(
  withTrace("getOpenWikiPageReportCount", async () => {
    try {
      return await countOpenWikiPageReports(
        getApplicationContext(),
        await getRequestActor(),
      );
    } catch (error) {
      return throwApplicationErrorForPage(error);
    }
  }),
);
