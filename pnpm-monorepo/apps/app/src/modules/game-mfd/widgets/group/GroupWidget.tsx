"use client";

import {
  DASHBOARD_WIDGETS,
  DashboardGroupCellKind,
  DashboardGroupLayout,
  DashboardGroupSource,
  DashboardWidgetType,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import type { ComponentType } from "react";
import styles from "../../components/hud/hud.module.css";
import { HudEmptyText } from "../../components/hud/HudDisplay";
import { useDashboardGroups } from "../../runtime/DashboardGroupsContext";
import { GroupListStatus } from "../../runtime/groupEntries";
import type { WidgetOfType } from "../widgetDefinition";
import type { GroupAllKeyCitizen } from "./GroupAllKey";
import { getGroupCellLabel } from "./GroupCells";
import type { GroupSlotItem } from "./GroupEntry";
import {
  GroupCards,
  GroupColumns,
  GroupRows,
  GroupTiles,
  type GroupLayoutProps,
} from "./GroupLayouts";

const SOURCE_TEXTS: Readonly<Record<DashboardGroupSource, string>> = {
  [DashboardGroupSource.Everyone]: "EVERYONE",
  [DashboardGroupSource.Online]: "ONLINE",
  [DashboardGroupSource.SameShard]: "SAME SHARD",
  [DashboardGroupSource.Selection]: "SELECTED",
};

const LAYOUTS: Readonly<
  Record<DashboardGroupLayout, ComponentType<GroupLayoutProps>>
> = {
  [DashboardGroupLayout.Rows]: GroupRows,
  [DashboardGroupLayout.Cards]: GroupCards,
  [DashboardGroupLayout.Columns]: GroupColumns,
  [DashboardGroupLayout.Tiles]: GroupTiles,
};

const getEmptyText = (status: GroupListStatus, citizenCount: number) => {
  switch (status) {
    case GroupListStatus.Loading:
      return "LOADING";
    case GroupListStatus.Unavailable:
      return "NO DATA";
    case GroupListStatus.NoShard:
      return "NO SHARD";
    case GroupListStatus.Ready:
      return citizenCount > 0 ? null : "NO CITIZENS";
    default:
      throw new Error(`Unknown status of a list: ${status satisfies never}`);
  }
};

interface Props {
  readonly widget: WidgetOfType<DashboardWidgetType.Group>;
}

/**
 * The same cells for each citizen of a list, in one of four layouts. More
 * citizens make each place smaller, but never change the layout.
 */
export const GroupWidget = ({ widget }: Props) => {
  const { status, entries } = useDashboardGroups().getEntries(widget);
  const [firstCell] = widget.cells;
  const title =
    widget.label ??
    (widget.layout === DashboardGroupLayout.Tiles && firstCell
      ? getGroupCellLabel(firstCell)
      : DASHBOARD_WIDGETS[DashboardWidgetType.Group].name);
  const emptyText = getEmptyText(status, entries.length);

  const hasAllSlot =
    widget.has_all_keys &&
    widget.cells.some(({ kind }) => kind === DashboardGroupCellKind.Action);
  const items: GroupSlotItem[] = [
    ...entries.map((entry) => ({ isAll: false, entry }) as const),
    ...(hasAllSlot ? [{ isAll: true } as const] : []),
  ];
  const allKeyCitizens = entries.flatMap(
    ({ citizen, runtime }): GroupAllKeyCitizen[] =>
      runtime ? [{ citizenId: citizen.id, runtime }] : [],
  );
  const Layout = LAYOUTS[widget.layout];

  return (
    <section className={styles.display}>
      <div className="mb-1.5 flex items-center gap-1.5">
        <h2
          className={clsx(
            styles.label,
            "min-w-0 truncate text-xs font-medium tracking-wider",
          )}
          title={title}
        >
          {title}
        </h2>
        <span className="shrink-0 border border-(--hud-line) px-1 text-xs text-(--hud-dim)">
          {SOURCE_TEXTS[widget.source]}
        </span>
        {emptyText === null && (
          <span className="shrink-0 text-xs text-(--hud-dim)">
            {entries.length}
          </span>
        )}
      </div>

      {emptyText === null ? (
        <Layout
          widget={widget}
          items={items}
          allKeyCitizens={allKeyCitizens}
          citizenCount={entries.length}
        />
      ) : (
        <HudEmptyText>{emptyText}</HudEmptyText>
      )}
    </section>
  );
};
