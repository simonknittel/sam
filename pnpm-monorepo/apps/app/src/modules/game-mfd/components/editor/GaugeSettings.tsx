import { RadioGroup } from "@/modules/common/components/form/RadioGroup";
import {
  GAUGE_FIELDS,
  GaugeFieldId,
  getGaugeDisplays,
  type DashboardWidgetSettings,
  type DashboardWidgetWithSettings,
} from "@sam-monorepo/domain";
import { GAUGE_PRESENTATIONS } from "../../gauges/gaugePresentations";
import { GAUGE_DISPLAY_LABELS } from "./editorTexts";
import {
  GAUGE_FIELD_GROUP_TEXTS,
  GAUGE_FIELD_TEXTS,
  GaugeFieldGroup,
} from "./gaugeFieldTexts";
import { SettingsPicker } from "./SettingsPicker";

const GAUGE_ITEMS = Object.values(GaugeFieldGroup).flatMap((group) =>
  Object.values(GaugeFieldId)
    .filter((id) => GAUGE_FIELD_TEXTS[id].group === group)
    .map((id) => {
      const { path } = GAUGE_FIELDS[id];
      const { name } = GAUGE_FIELD_TEXTS[id];

      return {
        id,
        name,
        description: path,
        // The search finds a term only near the start of a text
        searchTerms: [
          ...name.split(" "),
          GAUGE_PRESENTATIONS[id].label,
          id,
          path,
          ...path.split("."),
        ],
        group: { id: group, name: GAUGE_FIELD_GROUP_TEXTS[group] },
      };
    }),
);

/** A gauge widget, or a gauge cell of a group widget */
type GaugeValue = Pick<
  DashboardWidgetWithSettings<DashboardWidgetSettings.Gauge>,
  "field_id" | "display"
>;

interface Props<Value extends GaugeValue> {
  readonly widget: Value;
  readonly onChange: (widget: Value) => void;
}

export const GaugeSettings = <Value extends GaugeValue>({
  widget,
  onChange,
}: Props<Value>) => {
  const displays = getGaugeDisplays(widget.field_id);

  return (
    <>
      <SettingsPicker
        label="Wert"
        searchPlaceholder="Wert suchen"
        items={GAUGE_ITEMS}
        value={widget.field_id}
        onChange={(fieldId) => {
          const newDisplays = getGaugeDisplays(fieldId);
          onChange({
            ...widget,
            field_id: fieldId,
            display: newDisplays.includes(widget.display)
              ? widget.display
              : newDisplays[0],
          });
        }}
      />

      {displays.length > 1 && (
        <div>
          <p className="mb-2 text-white/90">Anzeige</p>
          <RadioGroup
            name="display"
            label="Anzeige"
            items={displays.map((display) => ({
              value: display,
              label: GAUGE_DISPLAY_LABELS[display],
            }))}
            value={widget.display}
            onChange={(display) => onChange({ ...widget, display })}
          />
        </div>
      )}
    </>
  );
};
