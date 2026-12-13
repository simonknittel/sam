import {
  TableTile,
  type TableColumn,
} from "@/modules/common/components/TableTile";
import { searchAndSortList } from "@/modules/common/utils/searchAndSortList";
import { getRoles } from "@/modules/roles/queries/getRoles";
import { getManagedRoleTags } from "@/modules/roles/queries/getRoleTags";
import { type SearchParams } from "nuqs/server";
import { roleTagListFilters } from "../../utils/roleListFilters";
import { CreateRoleTagButton } from "./CreateRoleTagButton";
import { RoleTagRow } from "./RoleTagRow";

const COLUMNS: TableColumn[] = [
  { key: "tag", label: "Tag", track: "minmax(180px,1fr)", minWidth: 180 },
  {
    key: "description",
    label: "Beschreibung",
    track: "minmax(200px,2fr)",
    minWidth: 200,
  },
  {
    key: "roles",
    label: "Rollen",
    track: "minmax(250px,3fr)",
    minWidth: 250,
  },
];

interface Props {
  readonly className?: string;
  readonly searchParams: Promise<SearchParams>;
}

export const RoleTagsTable = async ({ className, searchParams }: Props) => {
  const filters = await roleTagListFilters.load(searchParams);

  const [tags, roles] = await Promise.all([getManagedRoleTags(), getRoles()]);

  const roleById = new Map(
    roles.map((role) => [
      role.id,
      { id: role.id, name: role.name, icon: role.icon },
    ]),
  );

  const filteredTags = searchAndSortList(tags, {
    search: { query: filters.q, getTexts: (tag) => [tag.name] },
  });

  return (
    <TableTile
      className={className}
      heading="Tags"
      cta={<CreateRoleTagButton />}
      columns={COLUMNS}
      isEmpty={filteredTags.length === 0}
      emptyMessage="Keine Tags vorhanden"
      activeFilters={
        tags.length > 0 ? roleTagListFilters.getActiveFilters(filters) : null
      }
      filteredEmptyMessage="Kein Tag passt zu dieser Suche."
    >
      {filteredTags.map((tag) => (
        <RoleTagRow
          key={tag.id}
          tag={tag}
          roles={tag.roleIds.flatMap((roleId) => {
            const role = roleById.get(roleId);
            return role ? [role] : [];
          })}
        />
      ))}
    </TableTile>
  );
};
