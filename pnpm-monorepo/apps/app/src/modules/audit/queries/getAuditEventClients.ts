import {
  getApplicationContext,
  getRequestActor,
  throwApplicationErrorForPage,
} from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { listAuditEventClients } from "@sam-monorepo/application";
import { cache } from "react";

export const getAuditEventClients = cache(
  withTrace("getAuditEventClients", async () => {
    try {
      return await listAuditEventClients(
        getApplicationContext(),
        await getRequestActor(),
      );
    } catch (error) {
      return throwApplicationErrorForPage(error);
    }
  }),
);
