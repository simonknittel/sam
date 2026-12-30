import type { APIRequestContext } from "@playwright/test";
import { createHash } from "node:crypto";
import { expect, test } from "../fixtures/test";

const sha256 = (bytes: Buffer) =>
  createHash("sha256").update(bytes).digest("hex");

const getArchive = async (request: APIRequestContext, url: string) => {
  const response = await request.get(url);
  expect(response.status()).toBe(200);

  return response;
};

interface ClaudeMarketplace {
  readonly name: string;
  readonly plugins: readonly {
    readonly name: string;
    readonly source: {
      readonly source: string;
      readonly url: string;
      readonly sha256: string;
    };
  }[];
}

interface SkillDiscoveryIndex {
  readonly skills: readonly {
    readonly name: string;
    readonly type: string;
    readonly url: string;
    readonly digest: string;
  }[];
}

test.describe("the files for AI agents", () => {
  test("the Claude marketplace is public and gives the digest of the plugin archive", async ({
    request,
    stack,
  }) => {
    const marketplaceResponse = await request.get(
      `${stack.apiUrl}/ai-agents/claude/marketplace.json`,
    );
    expect(marketplaceResponse.status()).toBe(200);
    const marketplace = (await marketplaceResponse.json()) as ClaudeMarketplace;
    expect(marketplace.name).toBe("sam");
    const [plugin] = marketplace.plugins;
    if (!plugin) throw new Error("The marketplace has no plugin");
    expect(plugin.source.source).toBe("archive");

    const archiveResponse = await getArchive(request, plugin.source.url);
    expect(archiveResponse.headers()["content-type"]).toBe("application/zip");
    expect(sha256(await archiveResponse.body())).toBe(plugin.source.sha256);
  });

  test("the skill index is public and gives the digest of each skill archive", async ({
    request,
    stack,
  }) => {
    const indexResponse = await request.get(
      `${stack.apiUrl}/.well-known/agent-skills/index.json`,
    );
    expect(indexResponse.status()).toBe(200);
    const index = (await indexResponse.json()) as SkillDiscoveryIndex;
    expect(index.skills.map((entry) => entry.name)).toEqual([
      "sam-overview",
      "sam-permissions",
    ]);

    for (const entry of index.skills) {
      expect(entry.type).toBe("archive");
      const archiveResponse = await getArchive(request, entry.url);
      expect(`sha256:${sha256(await archiveResponse.body())}`).toBe(
        entry.digest,
      );
    }
  });
});
