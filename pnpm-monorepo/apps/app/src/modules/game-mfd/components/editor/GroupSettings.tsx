import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { RadioGroup } from "@/modules/common/components/form/RadioGroup";
import { Select } from "@/modules/common/components/form/Select";
import {
  DashboardGroupCellKind,
  DashboardGroupLayout,
  DashboardGroupSource,
  GaugeDisplay,
  GaugeFieldId,
  MAXIMUM_DASHBOARD_GROUP_CELLS,
  MAXIMUM_DASHBOARD_GROUP_ENTRIES,
  type DashboardGroupCell,
  type DashboardWidgetSettings,
  type DashboardWidgetWithSettings,
} from "@sam-monorepo/domain";
import { useId, useState, type ReactNode } from "react";
import { FaArrowDown, FaArrowUp, FaPlus, FaXmark } from "react-icons/fa6";
import type { GroupCitizen } from "../../runtime/groupEntries";
import { ActionSettings } from "./ActionSettings";
import { CheckboxField } from "./CheckboxField";
import { GAUGE_DISPLAY_LABELS } from "./editorTexts";
import { GAME_ACTION_TEXTS } from "./gameActionTexts";
import { GAUGE_FIELD_TEXTS } from "./gaugeFieldTexts";
import { GaugeSettings } from "./GaugeSettings";
import type { EditorGroupCitizens } from "./useEditorGroupCitizens";

type GroupDashboardWidget =
  DashboardWidgetWithSettings<DashboardWidgetSettings.Group>;

const SOURCE_ITEMS = [
  {
    value: DashboardGroupSource.Everyone,
    label: "Alle",
    hint: "Jeder Citizen, der seine Live-Daten mit dem Betrachter teilt.",
  },
  {
    value: DashboardGroupSource.Online,
    label: "Online",
    hint: "Nur wer gerade spielt.",
  },
  {
    value: DashboardGroupSource.SameShard,
    label: "Shard",
    hint: "Nur wer auf demselben Shard spielt wie der Betrachter. Beide brauchen im Spiel die Einstellung „Game Telemetry Debug Info“.",
  },
  {
    value: DashboardGroupSource.Selection,
    label: "Auswahl",
    hint: "Nur die Citizens, die du auswählst, in deiner Reihenfolge.",
  },
];

const LAYOUT_ITEMS = [
  { value: DashboardGroupLayout.Rows, label: "Zeilen" },
  { value: DashboardGroupLayout.Cards, label: "Karten" },
  { value: DashboardGroupLayout.Columns, label: "Spalten" },
  {
    value: DashboardGroupLayout.Tiles,
    label: "Kacheln",
    hint: "Eine Kachel zeigt genau einen Inhalt.",
  },
];

const NEW_GAUGE_CELL: DashboardGroupCell = {
  kind: DashboardGroupCellKind.Gauge,
  field_id: GaugeFieldId.Health,
  display: GaugeDisplay.Bar,
};

const NEW_ACTION_CELL: DashboardGroupCell = {
  kind: DashboardGroupCellKind.Action,
  action_name: "v_lights",
  hold_milliseconds: null,
};

const getCellText = (cell: DashboardGroupCell) => {
  const { kind } = cell;
  switch (kind) {
    case DashboardGroupCellKind.Gauge:
      return `${GAUGE_FIELD_TEXTS[cell.field_id].name} · ${GAUGE_DISPLAY_LABELS[cell.display]}`;
    case DashboardGroupCellKind.Action:
      return GAME_ACTION_TEXTS[cell.action_name];
    default:
      throw new Error(`Unknown kind of a cell: ${kind satisfies never}`);
  }
};

const moveItem = <Item,>(
  items: readonly Item[],
  index: number,
  offset: number,
) => {
  const newIndex = index + offset;
  if (newIndex < 0 || newIndex >= items.length) return [...items];

  const newItems = [...items];
  const [item] = newItems.splice(index, 1);
  if (item !== undefined) newItems.splice(newIndex, 0, item);
  return newItems;
};

interface Props {
  readonly widget: GroupDashboardWidget;
  readonly groupCitizens: EditorGroupCitizens;
  readonly onChange: (widget: GroupDashboardWidget) => void;
}

export const GroupSettings = ({ widget, groupCitizens, onChange }: Props) => (
  <>
    <div>
      <p className="mb-2 text-white/90">Citizens</p>
      <RadioGroup
        name="group_source"
        label="Citizens"
        items={SOURCE_ITEMS}
        value={widget.source}
        onChange={(source) =>
          onChange({
            ...widget,
            source,
            citizen_ids:
              source === DashboardGroupSource.Selection
                ? widget.citizen_ids
                : [],
          })
        }
        equalWidth
      />
      <p className="mt-2 text-xs text-white/40">
        Jeder Betrachter sieht nur die Live-Daten der Citizens, die sie mit ihm
        teilen. Aktionen sendet er nur mit einer Freigabe für Aktionen.
      </p>
    </div>

    {widget.source === DashboardGroupSource.Selection && (
      <CitizenSelection
        widget={widget}
        groupCitizens={groupCitizens}
        onChange={onChange}
      />
    )}

    <CheckboxField
      label="Mich zuerst zeigen"
      hint="Die eigenen Werte des Betrachters stehen vorne"
      isChecked={widget.includes_viewer}
      onChange={(includesViewer) =>
        onChange({
          ...widget,
          includes_viewer: includesViewer,
          citizen_ids: widget.citizen_ids.slice(
            0,
            MAXIMUM_DASHBOARD_GROUP_ENTRIES - (includesViewer ? 1 : 0),
          ),
        })
      }
    />

    <div>
      <p className="mb-2 text-white/90">Anordnung</p>
      <RadioGroup
        name="group_layout"
        label="Anordnung"
        items={LAYOUT_ITEMS}
        value={widget.layout}
        onChange={(layout) =>
          onChange({
            ...widget,
            layout,
            cells:
              layout === DashboardGroupLayout.Tiles
                ? widget.cells.slice(0, 1)
                : widget.cells,
          })
        }
        equalWidth
      />
    </div>

    <CellList widget={widget} onChange={onChange} />

    <CheckboxField
      label="ALL-Tasten"
      hint="Je Aktion eine Taste für alle Citizens. Zerstörerische Aktionen brauchen auch dort langes Drücken."
      isChecked={widget.has_all_keys}
      onChange={(hasAllKeys) =>
        onChange({ ...widget, has_all_keys: hasAllKeys })
      }
    />
  </>
);

interface CitizenSelectionProps {
  readonly widget: GroupDashboardWidget;
  readonly groupCitizens: EditorGroupCitizens;
  readonly onChange: (widget: GroupDashboardWidget) => void;
}

const CitizenSelection = ({
  widget,
  groupCitizens: { candidates, isCandidatesError, citizens },
  onChange,
}: CitizenSelectionProps) => {
  const selectId = useId();
  const citizensById = new Map(
    citizens.map((citizen) => [citizen.id, citizen]),
  );
  const candidateIds = new Set(candidates?.map(({ id }) => id));
  const maximum =
    MAXIMUM_DASHBOARD_GROUP_ENTRIES - (widget.includes_viewer ? 1 : 0);
  const selectableCitizens =
    candidates?.filter(({ id }) => !widget.citizen_ids.includes(id)) ?? [];
  const setCitizenIds = (citizenIds: string[]) =>
    onChange({ ...widget, citizen_ids: citizenIds });

  return (
    <div className="flex flex-col gap-2">
      {widget.citizen_ids.length > 0 ? (
        <ol className="flex flex-col gap-1">
          {widget.citizen_ids.map((citizenId, index) => (
            <SettingsListItem
              key={citizenId}
              text={getCitizenName(citizensById.get(citizenId))}
              hint={
                candidates && !candidateIds.has(citizenId)
                  ? "Teilt keine Live-Daten mit dir"
                  : undefined
              }
              index={index}
              count={widget.citizen_ids.length}
              onMove={(offset) =>
                setCitizenIds(moveItem(widget.citizen_ids, index, offset))
              }
              onRemove={() =>
                setCitizenIds(
                  widget.citizen_ids.filter((id) => id !== citizenId),
                )
              }
            />
          ))}
        </ol>
      ) : (
        <p className="text-sm text-amber-400">Noch kein Citizen ausgewählt.</p>
      )}

      {isCandidatesError ? (
        <p className="text-sm text-red-500">
          Die Citizens konnten nicht geladen werden.
        </p>
      ) : (
        widget.citizen_ids.length < maximum && (
          <div>
            <label htmlFor={selectId} className="sr-only">
              Citizen hinzufügen
            </label>
            <Select
              id={selectId}
              value=""
              disabled={!candidates || selectableCitizens.length <= 0}
              onChange={(event) => {
                if (event.target.value)
                  setCitizenIds([...widget.citizen_ids, event.target.value]);
              }}
            >
              <option value="">
                {getAddCitizenText(candidates, selectableCitizens)}
              </option>
              {selectableCitizens.map((citizen) => (
                <option key={citizen.id} value={citizen.id}>
                  {getCitizenName(citizen)}
                </option>
              ))}
            </Select>
          </div>
        )
      )}
    </div>
  );
};

const getCitizenName = (citizen: GroupCitizen | undefined) =>
  citizen?.handle ?? "Unbekannter Citizen";

const getAddCitizenText = (
  candidates: readonly GroupCitizen[] | null,
  selectableCitizens: readonly GroupCitizen[],
) => {
  if (!candidates) return "Lädt …";
  if (selectableCitizens.length <= 0)
    return candidates.length > 0
      ? "Alle Citizens sind ausgewählt"
      : "Niemand teilt Live-Daten mit dir";
  return "Citizen hinzufügen …";
};

interface CellListProps {
  readonly widget: GroupDashboardWidget;
  readonly onChange: (widget: GroupDashboardWidget) => void;
}

/** The cells of each citizen. One cell at a time shows its settings. */
const CellList = ({ widget, onChange }: CellListProps) => {
  const [openIndex, setOpenIndex] = useState<number | null>(null);
  const { cells } = widget;
  const maximum =
    widget.layout === DashboardGroupLayout.Tiles
      ? 1
      : MAXIMUM_DASHBOARD_GROUP_CELLS;
  const setCells = (newCells: DashboardGroupCell[]) =>
    onChange({ ...widget, cells: newCells });
  const changeCell = (index: number, cell: DashboardGroupCell) =>
    setCells(
      cells.map((oldCell, cellIndex) => (cellIndex === index ? cell : oldCell)),
    );
  const addCell = (cell: DashboardGroupCell) => {
    setCells([...cells, cell]);
    setOpenIndex(cells.length);
  };

  return (
    <div className="flex flex-col gap-2">
      <p className="text-white/90">Inhalte je Citizen</p>

      <ol className="flex flex-col gap-1">
        {cells.map((cell, index) => (
          <SettingsListItem
            key={index}
            text={getCellText(cell)}
            index={index}
            count={cells.length}
            isOpen={openIndex === index}
            onOpen={() => setOpenIndex(openIndex === index ? null : index)}
            onMove={(offset) => {
              setCells(moveItem(cells, index, offset));
              setOpenIndex(null);
            }}
            // The schema needs at least one cell
            onRemove={
              cells.length > 1
                ? () => {
                    setCells(
                      cells.filter((_, cellIndex) => cellIndex !== index),
                    );
                    setOpenIndex(null);
                  }
                : undefined
            }
          >
            <CellSettings
              cell={cell}
              onChange={(newCell) => changeCell(index, newCell)}
            />
          </SettingsListItem>
        ))}
      </ol>

      {cells.length < maximum && (
        <div className="flex flex-wrap gap-2">
          <Button2
            type="button"
            variant={Button2Variant.Secondary}
            onClick={() => addCell(NEW_GAUGE_CELL)}
          >
            <FaPlus /> Wert
          </Button2>
          <Button2
            type="button"
            variant={Button2Variant.Secondary}
            onClick={() => addCell(NEW_ACTION_CELL)}
          >
            <FaPlus /> Aktion
          </Button2>
        </div>
      )}
    </div>
  );
};

interface CellSettingsProps {
  readonly cell: DashboardGroupCell;
  readonly onChange: (cell: DashboardGroupCell) => void;
}

const CellSettings = ({ cell, onChange }: CellSettingsProps) => {
  const { kind } = cell;
  switch (kind) {
    case DashboardGroupCellKind.Gauge:
      return <GaugeSettings widget={cell} onChange={onChange} />;
    case DashboardGroupCellKind.Action:
      return <ActionSettings widget={cell} onChange={onChange} />;
    default:
      throw new Error(`Unknown kind of a cell: ${kind satisfies never}`);
  }
};

interface SettingsListItemProps {
  readonly text: string;
  readonly hint?: string;
  readonly index: number;
  readonly count: number;
  readonly isOpen?: boolean;
  /** Undefined: the item has no settings */
  readonly onOpen?: () => void;
  readonly onMove: (offset: number) => void;
  /** Undefined: the item must stay */
  readonly onRemove?: () => void;
  readonly children?: ReactNode;
}

const SettingsListItem = ({
  text,
  hint,
  index,
  count,
  isOpen = false,
  onOpen,
  onMove,
  onRemove,
  children,
}: SettingsListItemProps) => (
  <li className="rounded-secondary border border-neutral-800">
    <div className="flex items-center gap-1 p-1 pl-2">
      {onOpen ? (
        <button
          type="button"
          className="min-w-0 flex-1 truncate text-left hover:text-interaction-500 focus-visible:text-interaction-500 active:text-interaction-700"
          aria-expanded={isOpen}
          title={text}
          onClick={onOpen}
        >
          {text}
        </button>
      ) : (
        <span className="min-w-0 flex-1 truncate" title={text}>
          {text}
          {hint && <span className="block text-xs text-white/40">{hint}</span>}
        </span>
      )}

      <Button2
        type="button"
        variant={Button2Variant.IconOnly}
        tooltip="Nach oben"
        disabled={index <= 0}
        onClick={() => onMove(-1)}
      >
        <FaArrowUp />
      </Button2>
      <Button2
        type="button"
        variant={Button2Variant.IconOnly}
        tooltip="Nach unten"
        disabled={index >= count - 1}
        onClick={() => onMove(1)}
      >
        <FaArrowDown />
      </Button2>
      {onRemove && (
        <Button2
          type="button"
          variant={Button2Variant.IconOnly}
          tooltip="Entfernen"
          onClick={onRemove}
        >
          <FaXmark />
        </Button2>
      )}
    </div>

    {isOpen && children && (
      <div className="flex flex-col gap-4 border-t border-neutral-800 p-2">
        {children}
      </div>
    )}
  </li>
);
