import {
  DASHBOARD_WIDGETS,
  DashboardWidgetGroup,
  DashboardWidgetType,
  createDefaultWidget,
  type DashboardAccentColor,
} from "@sam-monorepo/domain";
import { useId } from "react";
import { WIDGET_DESCRIPTIONS, WIDGET_GROUP_LABELS } from "./editorTexts";
import { WidgetPreview } from "./WidgetPreview";

const GROUPS = Object.values(DashboardWidgetGroup).map((group) => ({
  group,
  types: Object.values(DashboardWidgetType).filter(
    (type) => DASHBOARD_WIDGETS[type].group === group,
  ),
}));

/** No document contains the widget of a preview */
const PREVIEW_WIDGET_ID = "00000000-0000-4000-8000-000000000000";

interface Props {
  readonly accentColor: DashboardAccentColor;
  readonly pageIds: readonly string[];
  readonly onAdd: (type: DashboardWidgetType) => void;
}

export const WidgetCatalogPanel = ({ accentColor, pageIds, onAdd }: Props) => (
  <div className="flex flex-col gap-6">
    {GROUPS.map(({ group, types }) => (
      <section key={group}>
        <h3 className="mb-2 text-sm font-bold text-neutral-500">
          {WIDGET_GROUP_LABELS[group]}
        </h3>

        <ul className="grid grid-cols-2 gap-2 lg:grid-cols-1">
          {types.map((type) => (
            <li key={type}>
              <CatalogEntry
                type={type}
                accentColor={accentColor}
                pageIds={pageIds}
                onAdd={onAdd}
              />
            </li>
          ))}
        </ul>
      </section>
    ))}
  </div>
);

interface CatalogEntryProps extends Props {
  readonly type: DashboardWidgetType;
}

const CatalogEntry = ({
  type,
  accentColor,
  pageIds,
  onAdd,
}: CatalogEntryProps) => {
  const { name, sizes } = DASHBOARD_WIDGETS[type];
  const descriptionId = useId();
  const previewWidget = createDefaultWidget(
    type,
    { id: PREVIEW_WIDGET_ID, x: 0, y: 0, ...sizes.default },
    pageIds,
  );

  return (
    <div className="relative flex size-full flex-col gap-2 rounded-secondary bg-neutral-900 p-2 transition-colors hover:bg-neutral-800 active:bg-neutral-700">
      <div className="h-24 w-full rounded-secondary bg-black p-2">
        <WidgetPreview widget={previewWidget} accentColor={accentColor} />
      </div>

      <p className="font-mono text-sm uppercase">{name}</p>
      <p id={descriptionId} className="text-xs text-neutral-400">
        {WIDGET_DESCRIPTIONS[type]}
      </p>

      {/* Above the preview, because a button cannot contain the keys of a widget */}
      <button
        type="button"
        aria-label={`${name} hinzufügen`}
        aria-describedby={descriptionId}
        onClick={() => onAdd(type)}
        className="absolute inset-0 cursor-pointer rounded-secondary outline-offset-2 outline-interaction-700 focus-visible:outline-2"
      />
    </div>
  );
};
