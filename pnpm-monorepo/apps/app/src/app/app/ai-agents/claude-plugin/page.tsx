import { getApplicationUrls } from "@/modules/application";
import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { ClaudePluginTile } from "@/modules/mcp-settings/components/ClaudePluginTile";
import { McpServerDisabledNote } from "@/modules/mcp-settings/components/McpServerDisabledNote";
import { AppId } from "@sam-monorepo/domain";
import {
  CLAUDE_MARKETPLACE_PATH,
  CLAUDE_PLUGIN_ARCHIVE_PATH,
} from "@sam-monorepo/mcp";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Plugin für Claude",
};

export default async function Page() {
  await authorizeAppPage(AppId.AiAgents, "/app/ai-agents/claude-plugin");

  const { mcpResourceUrl } = getApplicationUrls();

  return (
    <div className="flex flex-col gap-4">
      <McpServerDisabledNote />
      <ClaudePluginTile
        marketplaceUrl={new URL(CLAUDE_MARKETPLACE_PATH, mcpResourceUrl).href}
        pluginArchiveUrl={
          new URL(CLAUDE_PLUGIN_ARCHIVE_PATH, mcpResourceUrl).href
        }
      />
    </div>
  );
}
