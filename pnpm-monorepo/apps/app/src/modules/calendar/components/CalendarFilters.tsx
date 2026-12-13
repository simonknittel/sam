import { RadioFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/RadioFilter";
import type { CalendarEntryTypeSetting } from "@sam-monorepo/application";
import { calendarListFilters } from "../utils/calendarListFilters";
import { CalendarTypeFilter } from "./CalendarTypeFilter";

interface Props {
  readonly settings: readonly CalendarEntryTypeSetting[];
  readonly canSaveSettings: boolean;
}

/** The status stays in the URL only, the type selection is saved */
export const CalendarFilters = ({ settings, canSaveSettings }: Props) => (
  <>
    <RadioFilter filter={calendarListFilters.fields.status} />

    <CalendarTypeFilter settings={settings} canSave={canSaveSettings} />
  </>
);
