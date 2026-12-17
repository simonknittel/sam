import { getApplicationUrls } from "@/modules/application";
import { getSkillArchiveUrl } from "@/modules/mcp-settings/utils/agentFileUrls";
import { createSkillDiscoveryIndex } from "@sam-monorepo/mcp";

/** Public, see `docs/architecture/mcp-server.md#files-for-ai-agents` */
export const GET = () => {
  const { baseUrl } = getApplicationUrls();

  return Response.json(
    createSkillDiscoveryIndex((skillName) =>
      getSkillArchiveUrl(baseUrl, skillName),
    ),
  );
};
