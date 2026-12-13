import { cache } from "react";
import { getAuditEventCreators } from "./getAuditEventCreators";

/** For the sidebar and the table of the system log */
export const getSystemLogFilterChoices = cache(async () => {
  const creators = await getAuditEventCreators();

  return {
    createdById: creators.map((creator) => ({
      value: creator.id,
      label: creator.name ?? creator.id,
    })),
  };
});
