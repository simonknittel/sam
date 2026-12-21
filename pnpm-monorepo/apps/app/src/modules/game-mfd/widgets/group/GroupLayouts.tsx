"use client";

import {
  DashboardGroupCellKind,
  DashboardGroupLayout,
  type DashboardGroupCell,
  type DashboardGroupWidget,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import type { ReactNode } from "react";
import styles from "../../components/hud/hud.module.css";
import { GroupAllKey, type GroupAllKeyCitizen } from "./GroupAllKey";
import { getGroupCellLabel, GroupCell } from "./GroupCells";
import {
  getGroupSlotName,
  GroupEntryRuntime,
  GroupName,
  GroupNoAccess,
  hasGroupSlotAccess,
  isGroupSlotStale,
  type GroupSlotItem,
} from "./GroupEntry";
import {
  arrangeGroupGrid,
  getColumnTracks,
  getRowTracks,
  getSlotSize,
  toGridTracks,
} from "./groupLayout";
import { GroupSlot } from "./GroupSlot";

export interface GroupLayoutProps {
  readonly widget: DashboardGroupWidget;
  readonly items: readonly GroupSlotItem[];
  /** The citizens with access, for the ALL keys */
  readonly allKeyCitizens: readonly GroupAllKeyCitizen[];
  readonly citizenCount: number;
}

interface GroupCellSlotProps extends Omit<GroupLayoutProps, "items"> {
  readonly item: GroupSlotItem;
  readonly cell: DashboardGroupCell;
  readonly className?: string;
}

/** A cell of a citizen, or the ALL key of an action cell */
const GroupCellSlot = ({
  item,
  cell,
  allKeyCitizens,
  citizenCount,
  className,
}: GroupCellSlotProps) => {
  if (!item.isAll) return <GroupCell cell={cell} className={className} />;
  if (cell.kind !== DashboardGroupCellKind.Action)
    return <div className={className} />;

  return (
    <div className={clsx("flex min-h-0 min-w-0 p-0.5", className)}>
      <GroupAllKey
        actionName={cell.action_name}
        holdMilliseconds={cell.hold_milliseconds}
        citizens={allKeyCitizens}
        citizenCount={citizenCount}
      />
    </div>
  );
};

const getSlotKey = (item: GroupSlotItem) =>
  item.isAll ? "all" : item.entry.citizen.id;

const SLOT_LINE_CLASS_NAME =
  "border-[color-mix(in_oklab,var(--hud-faint)_60%,transparent)]";

/** A row for each citizen, the cells in columns below their names */
export const GroupRows = (props: GroupLayoutProps) => {
  const { widget, items } = props;
  const slotSize = getSlotSize(DashboardGroupLayout.Rows, widget.cells);
  const tracks = toGridTracks(getRowTracks(widget.cells));

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="grid pb-1" style={{ gridTemplateColumns: tracks }}>
        <span />
        {widget.cells.map((cell, index) => (
          <GroupCellLabel key={index} cell={cell} className="text-center" />
        ))}
      </div>

      <div
        className="grid min-h-0 flex-1"
        style={{
          gridTemplateRows: `repeat(${items.length}, minmax(0, 1fr))`,
        }}
      >
        {items.map((item) => (
          <GroupSlot
            key={getSlotKey(item)}
            name={getGroupSlotName(item)}
            size={slotSize}
            isStale={isGroupSlotStale(item)}
            className={clsx("border-t first:border-t-0", SLOT_LINE_CLASS_NAME, {
              "border-dashed": item.isAll,
            })}
          >
            <GroupEntryRuntime item={item}>
              <div
                className="my-auto grid w-full items-center"
                style={{
                  gridTemplateColumns: tracks,
                  height: `calc(var(--hud-cell) * ${slotSize.height})`,
                }}
              >
                <GroupName item={item} className="text-base" />
                {hasGroupSlotAccess(item) ? (
                  widget.cells.map((cell, index) => (
                    <GroupCellSlot
                      key={index}
                      {...props}
                      item={item}
                      cell={cell}
                      className="h-full"
                    />
                  ))
                ) : (
                  <GroupNoAccess className="col-span-full col-start-2 h-full" />
                )}
              </div>
            </GroupEntryRuntime>
          </GroupSlot>
        ))}
      </div>
    </div>
  );
};

/** A column for each citizen, the cells in rows next to their names */
export const GroupColumns = (props: GroupLayoutProps) => {
  const { widget, items } = props;
  const slotSize = getSlotSize(DashboardGroupLayout.Columns, widget.cells);
  const tracks = toGridTracks(getColumnTracks(widget.cells));

  return (
    <div className="flex min-h-0 flex-1">
      <div
        className="grid w-20 shrink-0 pr-1"
        style={{ gridTemplateRows: tracks }}
      >
        <span />
        {widget.cells.map((cell, index) => (
          <GroupCellLabel
            key={index}
            cell={cell}
            className="self-center text-right"
          />
        ))}
      </div>

      <div
        className="grid min-w-0 flex-1"
        style={{
          gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))`,
        }}
      >
        {items.map((item) => (
          <GroupSlot
            key={getSlotKey(item)}
            name={getGroupSlotName(item)}
            size={slotSize}
            isStale={isGroupSlotStale(item)}
            className={clsx("border-l", SLOT_LINE_CLASS_NAME, {
              "border-dashed": item.isAll,
            })}
          >
            <GroupEntryRuntime item={item}>
              <div
                className="mx-auto grid h-full"
                style={{
                  gridTemplateRows: tracks,
                  width: `calc(var(--hud-cell) * ${slotSize.width})`,
                }}
              >
                <GroupName
                  item={item}
                  isVertical
                  className="justify-self-center pb-1 text-sm"
                />
                {hasGroupSlotAccess(item) ? (
                  widget.cells.map((cell, index) => (
                    <GroupCellSlot
                      key={index}
                      {...props}
                      item={item}
                      cell={cell}
                      className="py-0.5"
                    />
                  ))
                ) : (
                  <GroupNoAccess className="row-span-full row-start-2 [writing-mode:vertical-rl]" />
                )}
              </div>
            </GroupEntryRuntime>
          </GroupSlot>
        ))}
      </div>
    </div>
  );
};

/** A card for each citizen with the values above the keys */
export const GroupCards = (props: GroupLayoutProps) => {
  const { widget, items } = props;
  const slotSize = getSlotSize(DashboardGroupLayout.Cards, widget.cells);
  const { columns, rows } = arrangeGroupGrid(
    DashboardGroupLayout.Cards,
    items.length,
    slotSize,
  );
  const gaugeCells = widget.cells.filter(
    ({ kind }) => kind === DashboardGroupCellKind.Gauge,
  );
  const actionCells = widget.cells.filter(
    ({ kind }) => kind === DashboardGroupCellKind.Action,
  );

  return (
    <GroupGrid columns={columns} rows={rows}>
      {items.map((item) => (
        <GroupSlot
          key={getSlotKey(item)}
          name={getGroupSlotName(item)}
          size={slotSize}
          isStale={isGroupSlotStale(item)}
        >
          <GroupEntryRuntime item={item}>
            <article
              className={clsx(
                "flex min-h-0 min-w-0 flex-1 flex-col gap-0.5 border p-1",
                SLOT_LINE_CLASS_NAME,
                { "border-dashed": item.isAll },
              )}
            >
              <GroupName item={item} className="shrink-0 text-sm" />
              {hasGroupSlotAccess(item) ? (
                <>
                  {/* A taller card keeps the space below its content */}
                  {gaugeCells.map((cell, index) =>
                    item.isAll ? (
                      <div key={index} className="h-8 shrink-0" />
                    ) : (
                      <div
                        key={index}
                        className="grid h-8 shrink-0 grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)] items-center gap-1"
                      >
                        <GroupCellLabel cell={cell} />
                        <GroupCell cell={cell} className="h-full" />
                      </div>
                    ),
                  )}
                  {actionCells.length > 0 && (
                    <div className="flex h-12 shrink-0 gap-1">
                      {actionCells.map((cell, index) => (
                        <GroupCellSlot
                          key={index}
                          {...props}
                          item={item}
                          cell={cell}
                          className="min-w-0 flex-1"
                        />
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <GroupNoAccess />
              )}
            </article>
          </GroupEntryRuntime>
        </GroupSlot>
      ))}
    </GroupGrid>
  );
};

/** A tile for each citizen with its one cell above the name */
export const GroupTiles = (props: GroupLayoutProps) => {
  const { widget, items } = props;
  const slotSize = getSlotSize(DashboardGroupLayout.Tiles, widget.cells);
  const { columns, rows } = arrangeGroupGrid(
    DashboardGroupLayout.Tiles,
    items.length,
    slotSize,
  );
  const [cell] = widget.cells;
  if (!cell) return null;

  return (
    <GroupGrid columns={columns} rows={rows}>
      {items.map((item) => (
        <GroupSlot
          key={getSlotKey(item)}
          name={getGroupSlotName(item)}
          size={slotSize}
          isStale={isGroupSlotStale(item)}
        >
          <GroupEntryRuntime item={item}>
            <div
              className={clsx(
                "flex min-h-0 min-w-0 flex-1 flex-col items-center justify-center gap-1 border p-1",
                SLOT_LINE_CLASS_NAME,
                { "border-dashed": item.isAll },
              )}
            >
              {hasGroupSlotAccess(item) ? (
                // A taller tile keeps the space above and below its content
                <GroupCellSlot
                  {...props}
                  item={item}
                  cell={cell}
                  className="max-h-19 w-full flex-1"
                />
              ) : (
                <GroupNoAccess className="max-h-19 w-full" />
              )}
              <GroupName item={item} className="max-w-full text-sm" />
            </div>
          </GroupEntryRuntime>
        </GroupSlot>
      ))}
    </GroupGrid>
  );
};

interface GroupGridProps {
  readonly columns: number;
  readonly rows: number;
  readonly children: ReactNode;
}

const GroupGrid = ({ columns, rows, children }: GroupGridProps) => (
  <div
    className="grid min-h-0 flex-1 gap-1"
    style={{
      gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
      gridTemplateRows: `repeat(${rows}, minmax(0, 1fr))`,
    }}
  >
    {children}
  </div>
);

interface GroupCellLabelProps {
  readonly cell: DashboardGroupCell;
  readonly className?: string;
}

const GroupCellLabel = ({ cell, className }: GroupCellLabelProps) => {
  const label = getGroupCellLabel(cell);

  return (
    <span
      className={clsx(
        styles.label,
        "min-w-0 truncate text-xs font-medium tracking-wider",
        className,
      )}
      title={label}
    >
      {label}
    </span>
  );
};
