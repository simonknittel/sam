import {
  getApplicationContext,
  getOptionalRequestActor,
} from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { findWikiPageLinkTarget } from "@sam-monorepo/application";
import type { WikiPageLinkKey } from "@sam-monorepo/domain";
import { cache } from "react";

interface WikiPageLinkTarget {
  readonly pageId: string;
  readonly title: string;
  readonly href: string;
}

/**
 * The page of a page link, see `findWikiPageLinkTarget()`. Also null without
 * a session or without clearance: the shell calls it.
 */
export const getWikiPageLinkTarget = cache(
  withTrace(
    "getWikiPageLinkTarget",
    async (key: WikiPageLinkKey): Promise<WikiPageLinkTarget | null> => {
      if (!(await getOptionalRequestActor())) return null;

      const target = await findWikiPageLinkTarget(getApplicationContext(), {
        key,
      });
      if (!target) return null;

      return {
        pageId: target.pageId,
        title: target.title,
        href: `/app/wiki/${target.pageId}/${target.slug}`,
      };
    },
  ),
);
