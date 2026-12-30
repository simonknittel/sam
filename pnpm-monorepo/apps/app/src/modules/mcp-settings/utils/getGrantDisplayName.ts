import type { OwnGrant } from "@sam-monorepo/api-contract";

export const getGrantDisplayName = (
  grant: Pick<OwnGrant, "customName" | "clientName">,
) => grant.customName ?? grant.clientName;
