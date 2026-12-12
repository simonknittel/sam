import type { Prisma } from "@sam-monorepo/database/client";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  OPEN_DECISION_GROUP_LIMIT,
  OpenDecisionKind,
  type OpenDecisionGroup,
  type OpenDecisionSource,
} from "./openDecision.js";

/** `resolveWikiPageReport()` needs `wiki;manage` and a citizen */
const mayRead = (actor: Actor) =>
  actor.authorize("wiki", "manage") && actor.citizen !== null;

/** Like the reports page, also the reports of a page in the trash */
const OPEN_REPORT_WHERE = {
  resolvedAt: null,
} as const satisfies Prisma.WikiPageReportWhereInput;

const list = async (
  context: ApplicationContext,
): Promise<OpenDecisionGroup[]> => {
  const groups = await context.prisma.wikiPageReport.groupBy({
    by: ["pageId"],
    where: OPEN_REPORT_WHERE,
    _count: { _all: true },
    _min: { createdAt: true },
    orderBy: [{ _min: { createdAt: "asc" } }, { pageId: "asc" }],
    take: OPEN_DECISION_GROUP_LIMIT,
  });

  const pages = await context.prisma.wikiPage.findMany({
    where: { id: { in: groups.map((group) => group.pageId) } },
    select: { id: true, title: true },
  });
  const titlesById = new Map(pages.map((page) => [page.id, page.title]));

  return groups.flatMap((group): OpenDecisionGroup[] => {
    const title = titlesById.get(group.pageId);
    if (title === undefined || !group._min.createdAt) return [];

    return [
      {
        kind: OpenDecisionKind.WikiReport,
        subjectId: group.pageId,
        subjectName: title,
        count: group._count._all,
        oldestAt: group._min.createdAt,
      },
    ];
  });
};

export const WIKI_REPORT_DECISIONS: OpenDecisionSource = {
  mayRead,
  count: (context) =>
    context.prisma.wikiPageReport.count({ where: OPEN_REPORT_WHERE }),
  list,
};
