import { Select } from "@/modules/common/components/form/Select";
import {
  GAME_ACTION_CATEGORIES,
  GAME_ACTIONS,
  getGameAction,
  type DashboardWidgetSettings,
  type DashboardWidgetWithSettings,
} from "@sam-monorepo/domain";
import { useId } from "react";
import { GAME_ACTION_PRESENTATIONS } from "../../utils/gameActionPresentations";
import { HudIcon } from "../hud/HudIcon";
import {
  GAME_ACTION_CATEGORY_TEXTS,
  GAME_ACTION_TEXTS,
} from "./gameActionTexts";
import { SettingsPicker } from "./SettingsPicker";

const ACTION_ITEMS = GAME_ACTION_CATEGORIES.flatMap((category) =>
  GAME_ACTIONS.filter((action) => action.category === category).map(
    ({ name }) => ({
      id: name,
      name: GAME_ACTION_TEXTS[name],
      description: name,
      searchTerms: [GAME_ACTION_PRESENTATIONS[name].label, name],
      icon: (
        <HudIcon
          name={GAME_ACTION_PRESENTATIONS[name].icon}
          className="size-5"
        />
      ),
      group: { id: category, name: GAME_ACTION_CATEGORY_TEXTS[category] },
    }),
  ),
);

const HOLD_SECONDS = [0.5, 1, 2, 3, 5, 10];

const formatSeconds = (seconds: number) =>
  `${seconds.toLocaleString("de-DE")} ${seconds === 1 ? "Sekunde" : "Sekunden"}`;

/** An action widget, or an action cell of a group widget */
type ActionValue = Pick<
  DashboardWidgetWithSettings<DashboardWidgetSettings.Action>,
  "action_name" | "hold_milliseconds"
>;

interface Props<Value extends ActionValue> {
  readonly widget: Value;
  readonly onChange: (widget: Value) => void;
}

export const ActionSettings = <Value extends ActionValue>({
  widget,
  onChange,
}: Props<Value>) => {
  const holdId = useId();
  const { action_name, hold_milliseconds } = widget;

  // Another tool, for example the MCP server, can store each time
  const holdSeconds = new Set(HOLD_SECONDS);
  if (hold_milliseconds !== null) holdSeconds.add(hold_milliseconds / 1000);

  return (
    <>
      <div>
        <SettingsPicker
          label="Aktion"
          searchPlaceholder="Aktion suchen"
          items={ACTION_ITEMS}
          value={action_name}
          onChange={(newActionName) =>
            onChange({
              ...widget,
              action_name: newActionName,
              hold_milliseconds: getGameAction(newActionName)?.holdable
                ? hold_milliseconds
                : null,
            })
          }
        />

        <p className="mt-1 text-xs text-white/40">
          Name im Spiel: <span className="font-mono">{action_name}</span>
        </p>
      </div>

      {getGameAction(action_name)?.holdable && (
        <div>
          <label htmlFor={holdId} className="mb-2 block text-white/90">
            Taste im Spiel halten
          </label>
          <Select
            id={holdId}
            value={hold_milliseconds ?? ""}
            onChange={(event) =>
              onChange({
                ...widget,
                hold_milliseconds: event.target.value
                  ? Number(event.target.value)
                  : null,
              })
            }
          >
            <option value="">Nur kurz drücken</option>
            {[...holdSeconds]
              .toSorted((first, second) => first - second)
              .map((seconds) => (
                <option key={seconds} value={seconds * 1000}>
                  {formatSeconds(seconds)}
                </option>
              ))}
          </Select>
        </div>
      )}
    </>
  );
};
