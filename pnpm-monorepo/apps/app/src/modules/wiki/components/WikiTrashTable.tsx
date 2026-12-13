import { Table, TBody, THead, TRow } from "@/modules/common/components/Table";
import { formatDate } from "@/modules/common/utils/formatDate";
import {
  compareBy,
  searchAndSortList,
  SortOrder,
  type SortComparators,
} from "@/modules/common/utils/searchAndSortList";
import clsx from "clsx";
import { forbidden } from "next/navigation";
import { type SearchParams } from "nuqs/server";
import {
  getWikiContext,
  type WikiSharedContext,
  type WikiSharedContextPage,
} from "../queries/getWikiContext";
import { WikiTrashSort, wikiTrashFilters } from "../utils/wikiTrashFilters";
import { WikiPageIcon } from "./WikiPageIcon";
import { WikiTrashActions } from "./WikiTrashActions";

const COLUMNS = "minmax(200px,1fr) 140px 300px";

const getDeletedAt = (page: WikiSharedContextPage) => page.deletedAt;

const COMPARATORS: SortComparators<WikiSharedContextPage, WikiTrashSort> = {
  [WikiTrashSort.DeletedDescending]: compareBy(
    getDeletedAt,
    SortOrder.Descending,
  ),
  [WikiTrashSort.DeletedAscending]: compareBy(
    getDeletedAt,
    SortOrder.Ascending,
  ),
};

interface Props {
  readonly className?: string;
  readonly searchParams: Promise<SearchParams>;
  readonly context?: WikiSharedContext & {
    readonly allPages: WikiSharedContextPage[];
  };
  readonly canRestore?: boolean;
}

export const WikiTrashTable = async ({
  className,
  searchParams,
  context: givenContext,
  canRestore = true,
}: Props) => {
  const { sort, q } = await wikiTrashFilters.load(searchParams);

  const context = givenContext ?? (await getWikiContext());
  if (!context) forbidden();

  /**
   * Child pages of a deleted subtree are hidden — restoring/destroying the
   * subtree root covers them
   */
  const trashedPages = context.allPages.filter((page) => {
    if (page.deletedAt === null) return false;
    if (!context.permissions.get(page.id)?.canAdmin) return false;
    const parent = page.parentId
      ? context.pagesById.get(page.parentId)
      : undefined;
    return !parent?.deletedAt;
  });

  const sortedPages = searchAndSortList(trashedPages, {
    search: { query: q, getTexts: (page) => [page.title] },
    compare: COMPARATORS[sort],
  });

  return (
    <section className={clsx("rounded-primary bg-secondary p-4", className)}>
      <p className="mb-4 text-sm text-neutral-400">
        Gelöschte Seiten werden nach 30 Tagen endgültig entfernt.
      </p>

      <Table columns={COLUMNS} minWidth={640}>
        <THead>
          <th>Seite</th>

          <th>Gelöscht am</th>

          <th className="sr-only">Aktionen</th>
        </THead>

        <TBody>
          {sortedPages.map((page) => (
            <TrashRow key={page.id} page={page} canRestore={canRestore} />
          ))}
        </TBody>
      </Table>

      {sortedPages.length <= 0 && (
        <p className="text-neutral-500 italic">Der Papierkorb ist leer</p>
      )}
    </section>
  );
};

interface TrashRowProps {
  readonly page: WikiSharedContextPage;
  readonly canRestore: boolean;
}

const TrashRow = ({ page, canRestore }: TrashRowProps) => {
  return (
    <TRow className="h-10">
      <td className="overflow-hidden">
        <p
          className="flex items-center gap-2 px-2 font-bold"
          title={page.title}
        >
          {page.iconId && <WikiPageIcon iconId={page.iconId} />}
          <span className="truncate">{page.title}</span>
        </p>
      </td>

      <td>{formatDate(page.deletedAt)}</td>

      <td>
        {canRestore && (
          <WikiTrashActions
            pageId={page.id}
            title={page.title}
            className="flex flex-wrap items-center gap-2"
          />
        )}
      </td>
    </TRow>
  );
};
