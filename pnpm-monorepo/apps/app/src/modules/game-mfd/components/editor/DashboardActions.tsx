import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { Link } from "@/modules/common/components/Link";
import type { GameMfdDashboardDetails } from "@sam-monorepo/application";
import { FaRegCopy, FaShareAlt, FaTrash } from "react-icons/fa";
import { getGameMfdDashboardSharingPath } from "../../utils/gameMfdPaths";
import { DeleteDashboardButton } from "../DeleteDashboardButton";
import { DuplicateDashboardButton } from "../DuplicateDashboardButton";

interface Props {
  /** The saved dashboard, without the changes of the editor */
  readonly dashboard: GameMfdDashboardDetails;
  readonly hasChanges: boolean;
}

export const DashboardActions = ({ dashboard, hasChanges }: Props) => {
  const { id, name, grants, permissions } = dashboard;

  return (
    <div className="flex flex-col gap-2 border-t border-neutral-800 pt-4">
      <div className="flex flex-wrap gap-2">
        {permissions.canChangeAccess && (
          <Button2
            as={Link}
            href={getGameMfdDashboardSharingPath(id)}
            variant={Button2Variant.Secondary}
          >
            <FaShareAlt />
            Teilen
          </Button2>
        )}

        {/* The action opens the copy, and the copy has only the saved state */}
        <DuplicateDashboardButton
          dashboard={{ id, name }}
          trigger={
            <Button2
              type="button"
              variant={Button2Variant.Secondary}
              disabled={hasChanges}
            >
              <FaRegCopy />
              Duplizieren
            </Button2>
          }
        />

        {permissions.canManage && (
          <DeleteDashboardButton
            dashboard={{ id, name, isShared: grants.length > 0 }}
            trigger={(isPending) => (
              <Button2
                type="submit"
                variant={Button2Variant.Secondary}
                disabled={isPending}
              >
                {isPending ? <AsciiSpinner /> : <FaTrash />}
                Löschen
              </Button2>
            )}
          />
        )}
      </div>

      {hasChanges && (
        <p className="text-xs text-white/40">
          Zum Duplizieren musst du deine Änderungen erst speichern.
        </p>
      )}
    </div>
  );
};
