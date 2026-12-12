import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { isAdminModeActive } from "@/modules/auth/utils/isAdminModeActive";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { ConnectedClientsTile } from "@/modules/mcp-settings/components/ConnectedClientsTile";
import { McpServerDisabledNote } from "@/modules/mcp-settings/components/McpServerDisabledNote";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Verbundene Clients",
};

export default async function Page() {
  const { session } = await authorizeAppPage(
    AppId.AiAgents,
    "/app/ai-agents/clients",
  );

  return (
    <div className="flex flex-col gap-4">
      <McpServerDisabledNote />
      <SuspenseWithErrorBoundaryTile>
        <ConnectedClientsTile
          canManageAdminMode={await isAdminModeActive(session)}
        />
      </SuspenseWithErrorBoundaryTile>
    </div>
  );
}
