import type { ApplicationContext } from "@sam-monorepo/application";
import {
  CLAUDE_MARKETPLACE_PATH,
  CLAUDE_PLUGIN_ARCHIVE_PATH,
  createClaudeMarketplace,
  createClaudePluginArchive,
  createSkillArchive,
  createSkillDiscoveryIndex,
  getSkillArchivePath,
  listSkillNames,
  SKILL_DISCOVERY_INDEX_PATH,
  type Archive,
} from "@sam-monorepo/mcp";
import type { FastifyInstance } from "fastify";
import { basename } from "node:path/posix";

/**
 * The files for AI agents (see `docs/architecture/mcp-server.md`). They change
 * only with a release, thus the service makes them once at the start.
 */
export const registerAgentFiles = (
  scope: FastifyInstance,
  context: ApplicationContext,
) => {
  const toUrl = (path: string) => new URL(path, context.urls.mcpResourceUrl);

  const registerDocument = (path: string, document: object) => {
    scope.get(path, async () => document);
  };

  const registerArchive = (path: string, { bytes }: Archive) => {
    scope.get(path, async (_request, reply) =>
      reply
        .type("application/zip")
        .header(
          "content-disposition",
          `attachment; filename="${basename(path)}"`,
        )
        .send(bytes),
    );
  };

  registerDocument(
    CLAUDE_MARKETPLACE_PATH,
    createClaudeMarketplace(context, toUrl(CLAUDE_PLUGIN_ARCHIVE_PATH)),
  );
  registerArchive(
    CLAUDE_PLUGIN_ARCHIVE_PATH,
    createClaudePluginArchive(context),
  );

  registerDocument(
    SKILL_DISCOVERY_INDEX_PATH,
    createSkillDiscoveryIndex((skillName) =>
      toUrl(getSkillArchivePath(skillName)),
    ),
  );
  for (const skillName of listSkillNames()) {
    const archive = createSkillArchive(skillName);
    if (!archive) throw new Error(`The skill ${skillName} has no archive`);

    registerArchive(getSkillArchivePath(skillName), archive);
  }
};
