import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { RadioGroup } from "@/modules/common/components/form/RadioGroup";
import { TextInput } from "@/modules/common/components/form/TextInput";
import {
  DASHBOARD_WIDGET_LABEL_MAXIMUM_LENGTH,
  DashboardWidgetType,
  GAUGE_FIELDS,
  GaugeFieldId,
  getGaugeDisplays,
  parseDashboardWidget,
  type DashboardPage,
  type DashboardWidget,
  type StoredDashboardWidget,
} from "@sam-monorepo/domain";
import { FaArrowLeft, FaCopy, FaTrash } from "react-icons/fa6";
import { ActionSettings } from "./ActionSettings";
import { CheckboxField } from "./CheckboxField";
import { GAUGE_DISPLAY_LABELS } from "./editorTexts";
import { SettingsPicker } from "./SettingsPicker";
import { getWidgetName } from "./widgetNames";

const GAUGE_ITEMS = Object.values(GaugeFieldId).map((id) => ({
  id,
  name: GAUGE_FIELDS[id].name,
}));

interface Props {
  readonly widget: StoredDashboardWidget;
  readonly pages: readonly DashboardPage[];
  readonly onChange: (widget: StoredDashboardWidget) => void;
  readonly onDuplicate: () => void;
  readonly onRemove: () => void;
  readonly onClose: () => void;
}

export const WidgetSettingsPanel = ({
  widget,
  pages,
  onChange,
  onDuplicate,
  onRemove,
  onClose,
}: Props) => {
  const knownWidget = parseDashboardWidget(widget);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-1">
        <Button2
          type="button"
          variant={Button2Variant.IconOnly}
          tooltip="Zurück zur Auswahl"
          onClick={onClose}
        >
          <FaArrowLeft />
        </Button2>
        <h2
          className="min-w-0 flex-1 truncate font-mono font-bold uppercase"
          title={getWidgetName(widget)}
        >
          {getWidgetName(widget)}
        </h2>
      </div>

      {knownWidget ? (
        <>
          <WidgetFields
            widget={knownWidget}
            pages={pages}
            onChange={onChange}
          />

          {/* The tabs of a page switcher have the names of the pages */}
          {knownWidget.type !== DashboardWidgetType.PageSwitcher && (
            <div>
              <TextInput
                label="Eigene Beschriftung"
                value={knownWidget.label ?? ""}
                maxLength={DASHBOARD_WIDGET_LABEL_MAXIMUM_LENGTH}
                onChange={(event) =>
                  onChange({
                    ...knownWidget,
                    // The schema refuses a label without a visible character
                    label: event.target.value.trimStart() || null,
                  })
                }
                onBlur={() =>
                  onChange({
                    ...knownWidget,
                    label: knownWidget.label?.trim() || null,
                  })
                }
              />
            </div>
          )}
        </>
      ) : (
        <p>SAM kennt dieses Widget nicht mehr. Du kannst es entfernen.</p>
      )}

      <div className="flex flex-wrap gap-2">
        {knownWidget && (
          <Button2
            type="button"
            variant={Button2Variant.Secondary}
            onClick={onDuplicate}
          >
            <FaCopy /> Duplizieren
          </Button2>
        )}
        <Button2
          type="button"
          variant={Button2Variant.Secondary}
          onClick={onRemove}
        >
          <FaTrash /> Entfernen
        </Button2>
      </div>

      <p className="hidden text-xs text-white/40 pointer-fine:block">
        Pfeiltasten verschieben das Widget, mit Umschalt ändern sie die Größe.
      </p>
    </div>
  );
};

interface WidgetFieldsProps {
  readonly widget: DashboardWidget;
  readonly pages: readonly DashboardPage[];
  readonly onChange: (widget: DashboardWidget) => void;
}

/** The settings that only some types have */
const WidgetFields = ({ widget, pages, onChange }: WidgetFieldsProps) => {
  if (widget.type === DashboardWidgetType.Gauge) {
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
  }

  if (widget.type === DashboardWidgetType.Action)
    return <ActionSettings widget={widget} onChange={onChange} />;

  if (widget.type === DashboardWidgetType.PageSwitcher)
    return (
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-white/90">Seiten</legend>
        {pages.map(({ id, name }) => {
          const isChecked = widget.page_ids.includes(id);
          // At least one tab stays
          if (isChecked && widget.page_ids.length <= 1)
            return (
              <p key={id} className="flex h-8 items-center">
                {name}
              </p>
            );

          return (
            <CheckboxField
              key={id}
              label={name}
              isChecked={isChecked}
              onChange={(isSelected) =>
                onChange({
                  ...widget,
                  // In the order of the pages
                  page_ids: pages
                    .map((page) => page.id)
                    .filter((pageId) =>
                      pageId === id
                        ? isSelected
                        : widget.page_ids.includes(pageId),
                    ),
                })
              }
            />
          );
        })}
      </fieldset>
    );

  if ("is_display_only" in widget)
    return (
      <CheckboxField
        label="Nur anzeigen"
        hint="Ohne Tasten, zum Beispiel gegen Fehldrücke"
        isChecked={widget.is_display_only}
        onChange={(isDisplayOnly) =>
          onChange({ ...widget, is_display_only: isDisplayOnly })
        }
      />
    );

  return null;
};
