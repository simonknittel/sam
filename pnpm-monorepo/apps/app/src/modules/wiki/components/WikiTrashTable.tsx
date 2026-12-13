import { TRow } from "@/modules/common/components/Table";
import {
  TableTile,
  type TableColumn,
} from "@/modules/common/components/TableTile";
import { formatDate } from "@/modules/common/utils/formatDate";
import {
  compareBy,
  searchAndSortList,
  SortOrder,
  type SortComparators,
} from "@/modules/common/utils/searchAndSortList";
import { forbidden } from "next/navigation";
import { type SearchParams } from "nuqs/server";
import {
  getWikiContext,
  type WikiSharedContext,
  type WikiSharedContextPage,
} from "../queries/getWikiContext";
import { wikiTrashFilters, WikiTrashSort } from "../utils/wikiTrashFilters";
import { WikiPageIcon } from "./WikiPageIcon";
import { WikiTrashActions } from "./WikiTrashActions";

const COLUMNS: TableColumn[] = [
  { key: "page", label: "Seite", track: "minmax(200px,1fr)", minWidth: 200 },
  { key: "deletedAt", label: "Gelöscht am", track: "140px", minWidth: 140 },
  {
    key: "actions",
    label: "Aktionen",
    track: "300px",
    minWidth: 300,
    headerClassName: "sr-only",
  },
];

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
  const filters = await wikiTrashFilters.load(searchParams);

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
    search: { query: filters.q, getTexts: (page) => [page.title] },
    compare: COMPARATORS[filters.sort],
  });

  return (
    <TableTile
      className={className}
      description="Gelöschte Seiten werden nach 30 Tagen endgültig entfernt."
      columns={COLUMNS}
      isEmpty={sortedPages.length === 0}
      emptyMessage="Der Papierkorb ist leer."
      activeFilters={
        trashedPages.length > 0
          ? wikiTrashFilters.getActiveFilters(filters)
          : null
      }
      filteredEmptyMessage="Keine gelöschte Seite passt zu dieser Suche."
    >
      {sortedPages.map((page) => (
        <TrashRow key={page.id} page={page} canRestore={canRestore} />
      ))}
    </TableTile>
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
