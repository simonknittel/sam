import { getApplicationContext } from "@/modules/application";
import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { ClaudePluginTile } from "@/modules/mcp-settings/components/ClaudePluginTile";
import { McpServerDisabledNote } from "@/modules/mcp-settings/components/McpServerDisabledNote";
import {
  getClaudeMarketplaceUrl,
  getClaudePluginArchiveUrl,
} from "@/modules/mcp-settings/utils/agentFileUrls";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Plugin für Claude",
};

export default async function Page() {
  await authorizeAppPage(AppId.AiAgents, "/app/ai-agents/claude-plugin");

  const { baseUrl } = getApplicationContext().urls;

  return (
    <div className="flex flex-col gap-4">
      <McpServerDisabledNote />
      <ClaudePluginTile
        marketplaceUrl={getClaudeMarketplaceUrl(baseUrl).href}
        pluginArchiveUrl={getClaudePluginArchiveUrl(baseUrl).href}
      />
    </div>
  );
}
