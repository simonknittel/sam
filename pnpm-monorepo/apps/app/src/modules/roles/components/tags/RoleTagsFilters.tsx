import { TextSearchFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/TextSearchFilter";
import { roleTagListFilters } from "../../utils/roleListFilters";

export const RoleTagsFilters = () => {
  return <TextSearchFilter filter={roleTagListFilters.fields.q} />;
};
