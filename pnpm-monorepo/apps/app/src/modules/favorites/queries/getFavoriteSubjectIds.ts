import {
  getApplicationContext,
  getOptionalRequestActor,
} from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { findOwnFavoriteSubjectIds } from "@sam-monorepo/application";
import type { FavoriteSubject } from "@sam-monorepo/domain";
import { cache } from "react";

export const getFavoriteSubjectIds = cache(
  withTrace(
    "getFavoriteSubjectIds",
    async (subject: FavoriteSubject): Promise<ReadonlySet<string>> => {
      const actor = await getOptionalRequestActor();
      if (!actor) return new Set();

      return findOwnFavoriteSubjectIds(getApplicationContext(), actor, subject);
    },
  ),
);
