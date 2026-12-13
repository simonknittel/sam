import { CitizenAvatarSize } from "@/modules/common/components/CitizenAvatarSize";
import { CitizenLink } from "@/modules/common/components/CitizenLink";
import { Link } from "@/modules/common/components/Link";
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
import { getCitizenDisplayName } from "@sam-monorepo/domain";
import { type SearchParams } from "nuqs/server";
import {
  getWikiPageReports,
  type WikiPageReportRow,
} from "../queries/getWikiPageReports";
import { getWikiPageRouteHref } from "../utils/wikiPageHref";
import {
  wikiReportFilters,
  WikiReportSort,
  WikiReportStatus,
} from "../utils/wikiReportFilters";
import { WikiPageIcon } from "./WikiPageIcon";

const COLUMNS: TableColumn[] = [
  { key: "message", label: "Grund", track: "minmax(200px,1fr)", minWidth: 200 },
  { key: "page", label: "Seite", track: "200px", minWidth: 200 },
  { key: "upload", label: "Dateianhang", track: "160px", minWidth: 160 },
  { key: "createdBy", label: "Gemeldet von", track: "160px", minWidth: 160 },
  { key: "createdAt", label: "Gemeldet am", track: "140px", minWidth: 140 },
  { key: "status", label: "Status", track: "110px", minWidth: 110 },
];

const getCreatedAt = (report: WikiPageReportRow) => report.createdAt;

const COMPARATORS: SortComparators<WikiPageReportRow, WikiReportSort> = {
  [WikiReportSort.CreatedDescending]: compareBy(
    getCreatedAt,
    SortOrder.Descending,
  ),
  [WikiReportSort.CreatedAscending]: compareBy(
    getCreatedAt,
    SortOrder.Ascending,
  ),
};

const matchesStatus = (status: WikiReportStatus, report: WikiPageReportRow) => {
  switch (status) {
    case WikiReportStatus.Open:
      return report.resolvedAt === null;
    case WikiReportStatus.Resolved:
      return report.resolvedAt !== null;
    case WikiReportStatus.All:
      return true;
    default:
      throw new Error(`Unknown status: ${status satisfies never}`);
  }
};

interface Props {
  readonly className?: string;
  readonly searchParams: Promise<SearchParams>;
}

export const WikiReportsTable = async ({ className, searchParams }: Props) => {
  const filters = await wikiReportFilters.load(searchParams);
  const { status, sort, q } = filters;

  const reports = await getWikiPageReports();

  const sortedReports = searchAndSortList(reports, {
    search: {
      query: q,
      getTexts: (report) => [
        report.page.title,
        report.uploadFileName,
        report.createdBy ? getCitizenDisplayName(report.createdBy) : null,
      ],
    },
    filter: (report) => matchesStatus(status, report),
    compare: COMPARATORS[sort],
  });

  return (
    <TableTile
      className={className}
      columns={COLUMNS}
      isEmpty={sortedReports.length === 0}
      emptyMessage="Keine Meldungen vorhanden"
      activeFilters={
        reports.length > 0 ? wikiReportFilters.getActiveFilters(filters) : null
      }
      filteredEmptyMessage="Keine Meldungen für diese Filter."
    >
      {sortedReports.map((report) => (
        <ReportRow key={report.id} report={report} />
      ))}
    </TableTile>
  );
};

interface ReportRowProps {
  readonly report: WikiPageReportRow;
}

const ReportRow = ({ report }: ReportRowProps) => {
  return (
    <TRow className="h-10">
      <td className="overflow-hidden">
        <Link
          href={`/app/wiki/reports/${report.id}`}
          className="flex h-8 items-center gap-2 rounded-secondary px-2 hover:bg-white/10"
          prefetch={false}
          title={report.message}
        >
          <p className="truncate font-bold">{report.message}</p>
        </Link>
      </td>

      <td className="overflow-hidden">
        {report.page.deletedAt === null ? (
          <Link
            href={getWikiPageRouteHref(report.page)}
            className="flex h-8 items-center gap-2 rounded-secondary px-2 hover:bg-white/10"
            prefetch={false}
            title={report.page.title}
          >
            {report.page.iconId && <WikiPageIcon iconId={report.page.iconId} />}
            <p className="truncate">{report.page.title}</p>
          </Link>
        ) : (
          <p
            className="flex items-center gap-2 px-2 text-white/40"
            title={`${report.page.title} (gelöscht)`}
          >
            {report.page.iconId && <WikiPageIcon iconId={report.page.iconId} />}
            <span className="truncate">{report.page.title} (gelöscht)</span>
          </p>
        )}
      </td>

      <td className="overflow-hidden">
        {report.uploadFileName ? (
          <p
            className="truncate px-2"
            title={
              report.uploadId === null
                ? `${report.uploadFileName} (gelöscht)`
                : report.uploadFileName
            }
          >
            {report.uploadFileName}
            {report.uploadId === null && (
              <span className="text-white/40"> (gelöscht)</span>
            )}
          </p>
        ) : (
          <p className="px-2 text-white/40">—</p>
        )}
      </td>

      <td className="truncate">
        <CitizenLink
          citizen={report.createdBy}
          avatarSize={CitizenAvatarSize.Row}
        />
      </td>

      <td>{formatDate(report.createdAt)}</td>

      <td>
        {report.resolvedAt === null ? (
          <span className="text-amber-400">Offen</span>
        ) : (
          <span className="text-green-500">Bearbeitet</span>
        )}
      </td>
    </TRow>
  );
};
