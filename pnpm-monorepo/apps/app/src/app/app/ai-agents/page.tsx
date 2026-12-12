import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { AiAgentsOverviewTile } from "@/modules/mcp-settings/components/AiAgentsOverviewTile";
import { InstallationOptionsTile } from "@/modules/mcp-settings/components/InstallationOptionsTile";
import { McpServerDisabledNote } from "@/modules/mcp-settings/components/McpServerDisabledNote";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Übersicht",
};

export default async function Page() {
  await authorizeAppPage(AppId.AiAgents, "/app/ai-agents");

  return (
    <div className="flex flex-col gap-4">
      <McpServerDisabledNote />
      <AiAgentsOverviewTile />
      <InstallationOptionsTile />
    </div>
  );
}
