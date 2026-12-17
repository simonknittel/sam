import { getApplicationUrls } from "@/modules/application";
import { CLAUDE_PLUGIN_ARCHIVE_FILE_NAME } from "@/modules/mcp-settings/utils/agentFileUrls";
import { archiveResponse } from "@/modules/mcp-settings/utils/archiveResponse";
import { createClaudePluginArchive } from "@sam-monorepo/mcp";

/** Public, see `docs/architecture/mcp-server.md#files-for-ai-agents` */
export const GET = () =>
  archiveResponse(
    createClaudePluginArchive({ urls: getApplicationUrls() }),
    CLAUDE_PLUGIN_ARCHIVE_FILE_NAME,
  );
