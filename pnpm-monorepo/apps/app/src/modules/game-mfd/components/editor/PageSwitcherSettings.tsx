import type {
  DashboardPage,
  DashboardWidgetSettings,
  DashboardWidgetWithSettings,
} from "@sam-monorepo/domain";
import { CheckboxField } from "./CheckboxField";

type PageSwitcherDashboardWidget =
  DashboardWidgetWithSettings<DashboardWidgetSettings.PageSwitcher>;

interface Props {
  readonly widget: PageSwitcherDashboardWidget;
  readonly pages: readonly DashboardPage[];
  readonly onChange: (widget: PageSwitcherDashboardWidget) => void;
}

export const PageSwitcherSettings = ({ widget, pages, onChange }: Props) => (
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
                  pageId === id ? isSelected : widget.page_ids.includes(pageId),
                ),
            })
          }
        />
      );
    })}
  </fieldset>
);
