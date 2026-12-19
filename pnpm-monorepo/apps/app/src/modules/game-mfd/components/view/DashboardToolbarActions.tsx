"use client";

import { Actions } from "@/modules/common/components/Actions";
import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { Link } from "@/modules/common/components/Link";
import type { GameMfdDashboardDetails } from "@sam-monorepo/application";
import { FaPen, FaRegCopy, FaShareAlt, FaTrash } from "react-icons/fa";
import {
  getGameMfdDashboardEditPath,
  getGameMfdDashboardSharingPath,
} from "../../utils/gameMfdPaths";
import { DeleteDashboardButton } from "../DeleteDashboardButton";
import { DuplicateDashboardButton } from "../DuplicateDashboardButton";

interface Props {
  readonly dashboard: GameMfdDashboardDetails;
}

export const DashboardToolbarActions = ({ dashboard }: Props) => {
  const { id, name, grants, permissions } = dashboard;

  return (
    <>
      {permissions.canEdit && (
        <Button2
          as={Link}
          href={getGameMfdDashboardEditPath(id)}
          variant={Button2Variant.Secondary}
        >
          <FaPen />
          <span className="max-md:sr-only">Bearbeiten</span>
        </Button2>
      )}

      <Actions>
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

        <DuplicateDashboardButton
          dashboard={{ id, name }}
          trigger={
            <Button2 type="button" variant={Button2Variant.Secondary}>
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
      </Actions>
    </>
  );
};
