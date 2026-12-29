import { cache } from "react";
import { getClientLabel } from "../utils/getClientLabel";
import { getAuditEventClients } from "./getAuditEventClients";
import { getAuditEventCreators } from "./getAuditEventCreators";

/** For the sidebar and the table of the system log */
export const getSystemLogFilterChoices = cache(async () => {
  const [creators, clients] = await Promise.all([
    getAuditEventCreators(),
    getAuditEventClients(),
  ]);

  return {
    createdById: creators.map((creator) => ({
      value: creator.id,
      label: creator.name ?? creator.id,
    })),
    connectionId: clients.map((client) => ({
      value: client.connectionId,
      label: `${getClientLabel(client)}${client.userName ? `, ${client.userName}` : ""}`,
    })),
  };
});
