import { cache } from "react";
import { getManagedRoleTags } from "./getRoleTags";

/** For the sidebar and the table of the roles */
export const getRoleListFilterChoices = cache(async () => {
  const tags = await getManagedRoleTags();

  return {
    tags: tags.map((tag) => ({ value: tag.id, label: tag.name })),
  };
});
