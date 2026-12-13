import {
  getApplicationContext,
  getRequestActor,
  throwApplicationErrorForPage,
} from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import {
  listOwnSessions,
  type SessionSort,
  type SessionStatus,
} from "@sam-monorepo/application";
import { cache } from "react";
import { getCurrentSessionId } from "./getCurrentSessionId";

export const getMySessions = cache(
  withTrace(
    "getMySessions",
    async (status: SessionStatus, sort: SessionSort) => {
      try {
        const [actor, currentSessionId] = await Promise.all([
          getRequestActor(),
          getCurrentSessionId(),
        ]);

        return await listOwnSessions(
          getApplicationContext(),
          actor,
          { status, sort },
          { currentSessionId },
        );
      } catch (error) {
        return throwApplicationErrorForPage(error);
      }
    },
  ),
);
