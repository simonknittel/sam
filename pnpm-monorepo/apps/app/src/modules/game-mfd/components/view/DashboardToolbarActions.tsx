"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { Link } from "@/modules/common/components/Link";
import type { GameMfdDashboardDetails } from "@sam-monorepo/application";
import { FaPen, FaRegCopy } from "react-icons/fa";
import { getGameMfdDashboardEditPath } from "../../utils/gameMfdPaths";
import { DuplicateDashboardButton } from "../DuplicateDashboardButton";

interface Props {
  readonly dashboard: GameMfdDashboardDetails;
}

/**
 * The editor has the other actions of a dashboard. A viewer who cannot open
 * the editor can only duplicate it.
 */
export const DashboardToolbarActions = ({ dashboard }: Props) => {
  const { id, name, permissions } = dashboard;

  if (permissions.canEdit)
    return (
      <Button2
        as={Link}
        href={getGameMfdDashboardEditPath(id)}
        variant={Button2Variant.Secondary}
      >
        <FaPen />
        <span className="max-md:sr-only">Bearbeiten</span>
      </Button2>
    );

  return (
    <DuplicateDashboardButton
      dashboard={{ id, name }}
      trigger={
        <Button2 type="button" variant={Button2Variant.Secondary}>
          <FaRegCopy />
          <span className="max-md:sr-only">Duplizieren</span>
        </Button2>
      }
    />
  );
};
