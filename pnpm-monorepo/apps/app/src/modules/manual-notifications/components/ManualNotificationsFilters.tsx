import { DateRangeFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/DateRangeFilter";
import { TextSearchFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/TextSearchFilter";
import { manualNotificationListFilters } from "../utils/manualNotificationListFilters";

export const ManualNotificationsFilters = () => {
  const { fields } = manualNotificationListFilters;

  return (
    <>
      <TextSearchFilter filter={fields.search} />

      <DateRangeFilter filter={fields.period} />
    </>
  );
};
