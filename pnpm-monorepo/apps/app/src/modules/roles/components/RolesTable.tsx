import { serializeCitizenTableSearchParams } from "@/modules/citizen/utils/citizenListFilters";
import { Link } from "@/modules/common/components/Link";
import { TRow } from "@/modules/common/components/Table";
import {
  TableTile,
  type TableColumn,
} from "@/modules/common/components/TableTile";
import {
  UploadedIcon,
  UploadedIconSize,
} from "@/modules/common/components/UploadedIcon";
import {
  compareBy,
  searchAndSortList,
  SortOrder,
  type SortComparators,
} from "@/modules/common/utils/searchAndSortList";
import type { ManagedRoleTag, RoleTableRow } from "@sam-monorepo/application";
import { type SearchParams } from "nuqs/server";
import { getRoleListFilterChoices } from "../queries/getRoleListFilterChoices";
import { getRolesForTable } from "../queries/getRoles";
import { getManagedRoleTags } from "../queries/getRoleTags";
import {
  RoleListFilter,
  roleListFilters,
  RoleListSort,
} from "../utils/roleListFilters";
import { RoleTagBadge } from "./tags/RoleTagBadge";

const CENTER = "text-center";

const COLUMNS: TableColumn[] = [
  { key: "role", label: "Rolle", track: "300px", minWidth: 300 },
  {
    key: "description",
    label: "Beschreibung",
    track: "minmax(200px,1fr)",
    minWidth: 200,
  },
  { key: "tags", label: "Tags", track: "minmax(160px,1fr)", minWidth: 160 },
  {
    key: "inheritance",
    label: "Vererbungen",
    track: "128px",
    minWidth: 128,
    headerClassName: CENTER,
  },
  {
    key: "maxAge",
    label: (
      <>
        Entfernung
        <br />
        nach
      </>
    ),
    track: "128px",
    minWidth: 128,
    headerClassName: CENTER,
  },
  {
    key: "assignAfterInactive",
    label: (
      <>
        Zuweisung
        <br />
        nach
      </>
    ),
    track: "128px",
    minWidth: 128,
    headerClassName: CENTER,
  },
  {
    key: "level",
    label: "Level",
    track: "80px",
    minWidth: 80,
    headerClassName: CENTER,
  },
  {
    key: "citizen",
    label: "Citizen",
    track: "80px",
    minWidth: 80,
    headerClassName: CENTER,
  },
];

const getName = (role: RoleTableRow) => role.name;
const getInheritanceCount = (role: RoleTableRow) => role.inheritanceCount;
const getCitizenCount = (role: RoleTableRow) => role.citizenCount;

const COMPARATORS: SortComparators<RoleTableRow, RoleListSort> = {
  [RoleListSort.NameAscending]: compareBy(getName, SortOrder.Ascending),
  [RoleListSort.NameDescending]: compareBy(getName, SortOrder.Descending),
  [RoleListSort.InheritanceCountDescending]: compareBy(
    getInheritanceCount,
    SortOrder.Descending,
  ),
  [RoleListSort.InheritanceCountAscending]: compareBy(
    getInheritanceCount,
    SortOrder.Ascending,
  ),
  [RoleListSort.CitizenCountDescending]: compareBy(
    getCitizenCount,
    SortOrder.Descending,
  ),
  [RoleListSort.CitizenCountAscending]: compareBy(
    getCitizenCount,
    SortOrder.Ascending,
  ),
};

const matchesFilter = (filter: RoleListFilter, role: RoleTableRow) => {
  switch (filter) {
    case RoleListFilter.All:
      return true;
    case RoleListFilter.HasInheritance:
      return role.inheritanceCount > 0;
    case RoleListFilter.HasLevel:
      return role.maxLevel != null;
    case RoleListFilter.HasCitizen:
      return role.citizenCount > 0;
    case RoleListFilter.NoCitizen:
      return role.citizenCount === 0;
    default:
      throw new Error(`Unknown filter: ${filter satisfies never}`);
  }
};

interface Props {
  readonly className?: string;
  readonly searchParams: Promise<SearchParams>;
}

export const RolesTable = async ({ className, searchParams }: Props) => {
  const [roles, allTags, filterChoices] = await Promise.all([
    getRolesForTable(),
    getManagedRoleTags(),
    getRoleListFilterChoices(),
  ]);
  const filters = await roleListFilters.load(searchParams, filterChoices);
  const { filter, sort, q, tags } = filters;

  const tagsByRoleId = new Map<string, ManagedRoleTag[]>();
  for (const tag of allTags) {
    for (const roleId of tag.roleIds) {
      tagsByRoleId.set(roleId, [...(tagsByRoleId.get(roleId) ?? []), tag]);
    }
  }

  const filterTagIds = new Set(tags);

  const sortedRoles = searchAndSortList(roles, {
    search: { query: q, getTexts: (role) => [role.name] },
    filter: (role) =>
      matchesFilter(filter, role) &&
      (filterTagIds.size === 0 ||
        (tagsByRoleId.get(role.id) ?? []).some((tag) =>
          filterTagIds.has(tag.id),
        )),
    compare: COMPARATORS[sort],
  });

  return (
    <TableTile
      className={className}
      columns={COLUMNS}
      isEmpty={sortedRoles.length === 0}
      emptyMessage="Keine Rollen vorhanden"
      activeFilters={
        roles.length > 0 ? roleListFilters.getActiveFilters(filters) : null
      }
      filteredEmptyMessage="Keine Rollen für diese Filter."
    >
      {sortedRoles.map((role) => (
        <RoleRow
          key={role.id}
          role={role}
          tags={tagsByRoleId.get(role.id) ?? []}
        />
      ))}
    </TableTile>
  );
};

interface RoleRowProps {
  readonly role: RoleTableRow;
  readonly tags: RoleTagsCellProps["tags"];
}

const RoleRow = ({ role, tags }: RoleRowProps) => {
  return (
    <TRow className="h-10">
      <td className="overflow-hidden">
        <Link
          href={`/app/roles/${role.id}`}
          className="flex h-8 items-center gap-2 rounded-secondary px-2 hover:bg-white/10"
          prefetch={false}
        >
          {role.icon ? (
            <div className="flex aspect-square size-6 flex-none items-center justify-center overflow-hidden rounded-secondary">
              <UploadedIcon upload={role.icon} size={UploadedIconSize.Medium} />
            </div>
          ) : (
            <div className="size-6 flex-none" />
          )}

          <p className="truncate font-bold" title={role.name}>
            {role.name}
          </p>
        </Link>
      </td>

      <td
        title={role.description || ""}
        className="truncate text-sm text-white/40"
      >
        {role.description || null}
      </td>

      <RoleTagsCell tags={tags} />

      <td>
        <Link
          href={`/app/roles/${role.id}/inheritance`}
          className="flex h-8 items-center justify-center gap-2 rounded-secondary px-2 hover:bg-white/10"
          prefetch={false}
        >
          {role.inheritanceCount > 0 ? role.inheritanceCount : null}
        </Link>
      </td>

      <td className="text-center">{role.maxAgeDays}</td>

      <td className="text-center">{role.assignAfterInactiveDays}</td>

      <td className="text-center">{role.maxLevel}</td>

      <td>
        <Link
          href={serializeCitizenTableSearchParams("/app/spynet/citizen", {
            role: [role.id],
          })}
          className="flex h-8 items-center justify-center gap-2 rounded-secondary px-2 hover:bg-white/10"
          prefetch={false}
        >
          {role.citizenCount > 0 ? role.citizenCount : null}
        </Link>
      </td>
    </TRow>
  );
};

interface RoleTagsCellProps {
  readonly tags: readonly Pick<
    ManagedRoleTag,
    "id" | "name" | "description" | "icon"
  >[];
}

/** The row has one line: tags that do not fit are cut off, the title lists all */
const RoleTagsCell = ({ tags }: RoleTagsCellProps) => {
  return (
    <td
      title={
        tags.length > 0 ? tags.map((tag) => tag.name).join(", ") : undefined
      }
      className="flex gap-1 overflow-hidden"
    >
      {tags.map((tag) => (
        <RoleTagBadge key={tag.id} tag={tag} className="flex-none" />
      ))}
    </td>
  );
};
