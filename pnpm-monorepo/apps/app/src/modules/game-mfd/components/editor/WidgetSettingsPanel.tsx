import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { TextInput } from "@/modules/common/components/form/TextInput";
import {
  DASHBOARD_WIDGET_LABEL_MAXIMUM_LENGTH,
  DashboardWidgetSettings,
  DashboardWidgetType,
  hasDashboardWidgetSettings,
  parseDashboardWidget,
  type DashboardPage,
  type DashboardWidget,
  type StoredDashboardWidget,
} from "@sam-monorepo/domain";
import { useState } from "react";
import { FaArrowLeft, FaCopy, FaTrash } from "react-icons/fa6";
import { AccentColorField } from "./AccentColorField";
import { ActionSettings } from "./ActionSettings";
import { CheckboxField } from "./CheckboxField";
import { GaugeSettings } from "./GaugeSettings";
import { GroupSettings } from "./GroupSettings";
import { PageSwitcherSettings } from "./PageSwitcherSettings";
import type { EditorGroupCitizens } from "./useEditorGroupCitizens";
import { getWidgetName } from "./widgetNames";

interface Props {
  readonly widget: StoredDashboardWidget;
  readonly pages: readonly DashboardPage[];
  readonly groupCitizens: EditorGroupCitizens;
  readonly onChange: (widget: StoredDashboardWidget) => void;
  readonly onDuplicate: () => void;
  readonly onRemove: () => void;
  readonly onClose: () => void;
}

export const WidgetSettingsPanel = ({
  widget,
  pages,
  groupCitizens,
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
            groupCitizens={groupCitizens}
            onChange={onChange}
          />

          {/* The tabs of a page switcher have the names of the pages */}
          {knownWidget.type !== DashboardWidgetType.PageSwitcher && (
            <LabelInput
              value={knownWidget.label}
              onChange={(label) => onChange({ ...knownWidget, label })}
            />
          )}

          <AccentColorField
            value={knownWidget.accent_color}
            onChange={(accentColor) =>
              onChange({ ...knownWidget, accent_color: accentColor })
            }
          />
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

interface LabelInputProps {
  readonly value: DashboardWidget["label"];
  readonly onChange: (value: DashboardWidget["label"]) => void;
}

/**
 * Keeps the typed text until the user leaves the field. A label has no spaces
 * at its ends, thus the space before the next word is not in the document.
 */
const LabelInput = ({ value, onChange }: LabelInputProps) => {
  const [typedText, setTypedText] = useState<string | null>(null);

  return (
    <div>
      <TextInput
        label="Eigene Beschriftung"
        value={typedText ?? value ?? ""}
        maxLength={DASHBOARD_WIDGET_LABEL_MAXIMUM_LENGTH}
        onChange={(event) => {
          setTypedText(event.target.value);
          // The schema refuses a label without a visible character
          onChange(event.target.value.trim() || null);
        }}
        onBlur={() => setTypedText(null)}
      />
    </div>
  );
};

interface WidgetFieldsProps {
  readonly widget: DashboardWidget;
  readonly pages: readonly DashboardPage[];
  readonly groupCitizens: EditorGroupCitizens;
  readonly onChange: (widget: DashboardWidget) => void;
}

/** The settings that only some types have */
const WidgetFields = ({
  widget,
  pages,
  groupCitizens,
  onChange,
}: WidgetFieldsProps) => {
  if (hasDashboardWidgetSettings(widget, DashboardWidgetSettings.None))
    return null;

  if (hasDashboardWidgetSettings(widget, DashboardWidgetSettings.Control))
    return (
      <CheckboxField
        label="Read-only"
        hint="Aktionen sind deaktiviert"
        isChecked={widget.is_display_only}
        onChange={(isDisplayOnly) =>
          onChange({ ...widget, is_display_only: isDisplayOnly })
        }
      />
    );

  if (hasDashboardWidgetSettings(widget, DashboardWidgetSettings.Gauge))
    return <GaugeSettings widget={widget} onChange={onChange} />;

  if (hasDashboardWidgetSettings(widget, DashboardWidgetSettings.Action))
    return <ActionSettings widget={widget} onChange={onChange} />;

  if (hasDashboardWidgetSettings(widget, DashboardWidgetSettings.PageSwitcher))
    return (
      <PageSwitcherSettings widget={widget} pages={pages} onChange={onChange} />
    );

  if (hasDashboardWidgetSettings(widget, DashboardWidgetSettings.Group))
    return (
      <GroupSettings
        widget={widget}
        groupCitizens={groupCitizens}
        onChange={onChange}
      />
    );

  throw new Error(`Unknown widget settings: ${widget satisfies never}`);
};
