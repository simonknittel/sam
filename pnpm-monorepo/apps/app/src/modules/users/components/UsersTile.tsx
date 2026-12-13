import { requireAuthenticationPage } from "@/modules/auth/server";
import { TableTile } from "@/modules/common/components/TableTile";
import { UserRole } from "@sam-monorepo/database/browser";
import { type SearchParams } from "nuqs/server";
import { getUsersWithEntities } from "../queries/getUsersWithEntities";
import { userListFilters } from "../utils/userListFilters";
import { USER_COLUMNS, USER_TABLE_CLASS_NAME, UserRow } from "./UserRow";

interface Props {
  readonly className?: string;
  readonly searchParams: Promise<SearchParams>;
}

export const UsersTile = async ({ className, searchParams }: Props) => {
  const filters = await userListFilters.load(searchParams);
  const { sort, q, banned, two_factor, cursor } = filters;

  const authentication = await requireAuthenticationPage();
  // The use cases check the same role: an admin who assumes a user gets the
  // role of that user
  const showBanActions = authentication.session.user.role === UserRole.ADMIN;

  const { users, nextCursor, prevCursor } = await getUsersWithEntities({
    sort,
    banStatus: banned,
    twoFactorStatus: two_factor,
    searchQuery: q,
    cursor,
  });

  return (
    <TableTile
      className={className}
      columns={USER_COLUMNS}
      tableClassName={USER_TABLE_CLASS_NAME}
      isEmpty={users.length === 0}
      emptyMessage="Keine User vorhanden."
      activeFilters={userListFilters.getActiveFilters(filters)}
      filteredEmptyMessage="Keine User für diese Filter."
      pagination={{ nextCursor, prevCursor }}
    >
      {users.map((row) => (
        <UserRow
          key={row.user.id}
          row={row}
          showBanActions={showBanActions}
          ownUserId={authentication.session.user.id}
        />
      ))}
    </TableTile>
  );
};
