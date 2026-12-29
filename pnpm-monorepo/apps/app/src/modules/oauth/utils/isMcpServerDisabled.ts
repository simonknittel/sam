import { getUnleashFlag } from "@/modules/common/utils/getUnleashFlag";
import { KillSwitchUnleashFlag } from "@sam-monorepo/domain";

/** The kill switch of the MCP server (see docs/architecture/mcp-server.md) */
export const isMcpServerDisabled = () =>
  getUnleashFlag(KillSwitchUnleashFlag.DisableMcpServer);
