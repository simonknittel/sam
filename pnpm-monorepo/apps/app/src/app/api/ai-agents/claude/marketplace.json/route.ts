import { getApplicationUrls } from "@/modules/application";
import { getClaudePluginArchiveUrl } from "@/modules/mcp-settings/utils/agentFileUrls";
import { createClaudeMarketplace } from "@sam-monorepo/mcp";

/** Public, see `docs/architecture/mcp-server.md#files-for-ai-agents` */
export const GET = () => {
  const urls = getApplicationUrls();

  return Response.json(
    createClaudeMarketplace({ urls }, getClaudePluginArchiveUrl(urls.baseUrl)),
  );
};
