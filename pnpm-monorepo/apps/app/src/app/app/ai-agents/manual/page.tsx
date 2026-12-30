import { getApplicationUrls } from "@/modules/application";
import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { McpServerDisabledNote } from "@/modules/mcp-settings/components/McpServerDisabledNote";
import { McpServerTile } from "@/modules/mcp-settings/components/McpServerTile";
import { SkillsTile } from "@/modules/mcp-settings/components/SkillsTile";
import { AppId } from "@sam-monorepo/domain";
import { getSkillArchivePath, listSkillNames } from "@sam-monorepo/mcp";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Manuell",
};

export default async function Page() {
  await authorizeAppPage(AppId.AiAgents, "/app/ai-agents/manual");

  const { mcpResourceUrl } = getApplicationUrls();

  return (
    <div className="flex flex-col gap-4">
      <McpServerDisabledNote />
      <McpServerTile mcpUrl={mcpResourceUrl.href} />
      <SkillsTile
        skillsUrl={mcpResourceUrl.origin}
        skillArchiveUrls={listSkillNames().map(
          (skillName) =>
            new URL(getSkillArchivePath(skillName), mcpResourceUrl).href,
        )}
      />
    </div>
  );
}
