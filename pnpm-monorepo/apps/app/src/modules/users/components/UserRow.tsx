import { CitizenPopover } from "@/modules/citizen/components/CitizenPopover";
import Avatar from "@/modules/common/components/Avatar";
import { CitizenLink } from "@/modules/common/components/CitizenLink";
import { Link } from "@/modules/common/components/Link";
import { PopoverBaseUI } from "@/modules/common/components/PopoverBaseUI";
import { TRow } from "@/modules/common/components/Table";
import type { TableColumn } from "@/modules/common/components/TableTile";
import { formatDate } from "@/modules/common/utils/formatDate";
import { BanUser } from "@/modules/users/components/BanUser";
import { DiscordTwoFactorStatus } from "@/modules/users/components/DiscordTwoFactorStatus";
import { UnbanUser } from "@/modules/users/components/UnbanUser";
import { VerifyEmailButton } from "@/modules/users/components/VerifyEmailButton";
import {
  UserRole,
  type Citizen,
  type User,
} from "@sam-monorepo/database/browser";
import { FaExternalLinkAlt } from "react-icons/fa";
import { FaCircleXmark } from "react-icons/fa6";

export const USER_COLUMNS: TableColumn[] = [
  { key: "discordId", label: "Discord ID", track: "240px", minWidth: 240 },
  { key: "userId", label: "User ID", track: "240px", minWidth: 240 },
  { key: "email", label: "E-Mail", track: "200px", minWidth: 200 },
  { key: "createdAt", label: "Registriert am", track: "150px", minWidth: 150 },
  {
    key: "emailVerified",
    label: "Datenschutzerklärung",
    track: "200px",
    minWidth: 200,
  },
  { key: "twoFactor", label: "Discord 2FA", track: "120px", minWidth: 120 },
  { key: "handle", label: "Handle", track: "150px", minWidth: 150 },
  { key: "banned", label: "Gesperrt", track: "150px", minWidth: 150 },
  {
    key: "spynet",
    label: <span className="sr-only">Spynet</span>,
    track: "24px",
    minWidth: 24,
  },
];

/** The column of the Spynet link only fits its label from `sm` upwards */
export const USER_TABLE_CLASS_NAME =
  "sm:[--table-columns:240px_240px_200px_150px_200px_120px_150px_150px_110px]";

export interface UserRowData {
  readonly user: Pick<
    User,
    | "id"
    | "name"
    | "image"
    | "createdAt"
    | "emailVerified"
    | "discordTwoFactorEnabled"
    | "bannedAt"
    | "bannedReason"
    | "role"
  > & {
    readonly bannedBy: Pick<Citizen, "id" | "handle" | "deletedAt"> | null;
  };
  /** Only the redacted email address reaches the browser */
  readonly redactedEmail: string | null;
  readonly discordId: string | null;
  readonly entity?: Pick<Citizen, "id">;
}

interface Props {
  readonly row: UserRowData;
  readonly showBanActions: boolean;
  readonly ownUserId: string;
}

export const UserRow = ({
  row: { user, redactedEmail, discordId, entity },
  showBanActions,
  ownUserId,
}: Props) => {
  return (
    <TRow className="h-14">
      <td className="overflow-hidden">
        <div className="flex items-center gap-2">
          <Avatar
            name={discordId}
            image={user.image}
            size={32}
            className="shrink-0"
          />
          {discordId ? (
            <span title={discordId} className="truncate">
              {discordId}
            </span>
          ) : (
            <span className="text-neutral-500 italic">-</span>
          )}
        </div>
      </td>

      <td className="overflow-hidden">
        <span title={user.id} className="block truncate">
          {user.id}
        </span>
      </td>

      <td className="overflow-hidden">
        {redactedEmail ? (
          <span title={redactedEmail} className="block truncate">
            {redactedEmail}
          </span>
        ) : (
          <span className="text-neutral-500 italic">-</span>
        )}
      </td>

      <td className="overflow-hidden">
        <span
          title={formatDate(user.createdAt) || undefined}
          className="block truncate"
        >
          {formatDate(user.createdAt)}
        </span>
      </td>

      <td className="overflow-hidden">
        {user.emailVerified ? (
          <span
            title={formatDate(user.emailVerified) || undefined}
            className="block truncate"
          >
            {formatDate(user.emailVerified)}
          </span>
        ) : (
          <VerifyEmailButton userId={user.id} />
        )}
      </td>

      <td className="overflow-hidden">
        <DiscordTwoFactorStatus enabled={user.discordTwoFactorEnabled} />
      </td>

      <td className="overflow-hidden">
        {user.name ? (
          <span title={user.name || undefined} className="block truncate">
            {user.name}
          </span>
        ) : (
          <span className="text-neutral-500 italic">-</span>
        )}
      </td>

      <td className="flex items-center gap-2 overflow-hidden">
        {user.bannedAt && (
          <PopoverBaseUI
            title="Details zur Sperre"
            trigger={
              <span className="ml-2 flex items-center gap-1">
                <FaCircleXmark className="text-red-500" /> Gesperrt
              </span>
            }
            childrenClassName="text-sm"
            hoverOnly
          >
            <div className="flex flex-col gap-1">
              <p>Gesperrt am: {formatDate(user.bannedAt)}</p>

              <p>
                Gesperrt von: <CitizenLink citizen={user.bannedBy} />
              </p>

              {user.bannedReason && <p>Grund: {user.bannedReason}</p>}
            </div>
          </PopoverBaseUI>
        )}

        {showBanActions &&
        user.id !== ownUserId &&
        user.role !== UserRole.ADMIN ? (
          user.bannedAt ? (
            <UnbanUser userId={user.id} />
          ) : (
            <BanUser userId={user.id} />
          )
        ) : null}
      </td>

      <td className="overflow-hidden">
        {entity?.id ? (
          <CitizenPopover citizenId={entity.id}>
            <Link
              href={`/app/spynet/citizen/${entity.id}`}
              className="flex items-center gap-2 text-brand-red-500 hover:text-brand-red-300"
            >
              <span className="hidden sm:inline">Spynet</span>{" "}
              <FaExternalLinkAlt />
            </Link>
          </CitizenPopover>
        ) : null}
      </td>
    </TRow>
  );
};
