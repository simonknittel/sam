import { RadioGroup } from "@/modules/common/components/form/RadioGroup";
import {
  GAUGE_FIELDS,
  GaugeFieldId,
  getGaugeDisplays,
  type DashboardWidgetSettings,
  type DashboardWidgetWithSettings,
} from "@sam-monorepo/domain";
import { GAUGE_DISPLAY_LABELS } from "./editorTexts";
import { SettingsPicker } from "./SettingsPicker";

const GAUGE_ITEMS = Object.values(GaugeFieldId).map((id) => ({
  id,
  name: GAUGE_FIELDS[id].name,
}));

type GaugeDashboardWidget =
  DashboardWidgetWithSettings<DashboardWidgetSettings.Gauge>;

interface Props {
  readonly widget: GaugeDashboardWidget;
  readonly onChange: (widget: GaugeDashboardWidget) => void;
}

export const GaugeSettings = ({ widget, onChange }: Props) => {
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
