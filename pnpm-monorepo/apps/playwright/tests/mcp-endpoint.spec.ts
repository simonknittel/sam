import { KillSwitchUnleashFlag } from "@sam-monorepo/domain";
import { createMcpCitizen } from "../fixtures/factories";
import {
  LEGACY_INITIALIZE_REQUEST,
  modernMcpRequest,
  postMcpEndpoint,
  UNSUPPORTED_PROTOCOL_VERSION_ERROR_CODE,
} from "../fixtures/mcp-client";
import { requestConnectionToken } from "../fixtures/oauth";
import { expect, test } from "../fixtures/test";
import { expectFlagPropagation, setUnleashFlag } from "../fixtures/unleash";

/** Two polled flag states */
const KILL_SWITCH_TEST_TIMEOUT = 120_000;

interface SkillsListResponse {
  readonly result: {
    readonly skills: readonly {
      readonly uri: string;
      readonly frontmatter: { readonly name: string };
      readonly resources: readonly {
        readonly uri: string;
        readonly size: number;
      }[];
    }[];
  };
}

interface JsonRpcErrorResponse {
  readonly error: { readonly code: number; readonly message: string };
}

/**
 * The MCP server of the API service with the real authentication service next
 * to it. The integration tests of `apps/auth` and `apps/api` have the refusals.
 */
test("a client without a token finds the authentication service", async ({
  request,
  stack,
}) => {
  const response = await postMcpEndpoint(
    request,
    stack,
    modernMcpRequest("server/discover"),
  );
  expect(response.status()).toBe(401);
  const metadataUrl = /resource_metadata="([^"]+)"/.exec(
    response.headers()["www-authenticate"] ?? "",
  )?.[1];
  expect(metadataUrl).toBe(
    `${stack.apiUrl}/.well-known/oauth-protected-resource/mcp`,
  );

  const resourceMetadata: unknown = await (
    await request.get(metadataUrl ?? "")
  ).json();
  expect(resourceMetadata).toEqual({
    resource: `${stack.apiUrl}/mcp`,
    authorization_servers: [stack.authUrl],
    scopes_supported: ["mcp"],
    bearer_methods_supported: ["header"],
  });

  const serverResponse = await request.get(
    `${stack.authUrl}/.well-known/oauth-authorization-server`,
  );
  expect(await serverResponse.json()).toMatchObject({
    issuer: stack.authUrl,
    client_id_metadata_document_supported: true,
  });
});

test("a connected client calls a tool and reads the skills", async ({
  prisma,
  request,
  stack,
  authorizeMcpClient,
  connectMcpClient,
}) => {
  const citizen = await createMcpCitizen(prisma, { handle: "mcp-nutzer" });
  const { accessToken } = await authorizeMcpClient(citizen.user);
  const client = await connectMcpClient(accessToken);

  const discovery = await client.discover();
  expect(discovery.instructions).toContain("get_user");
  expect(discovery.capabilities.extensions).toHaveProperty([
    "io.modelcontextprotocol/skills",
  ]);
  expect(await client.listToolNames()).toContain("get_user");

  const result = await client.callTool("get_user");
  expect(result.isError).toBeFalsy();
  expect(result.structuredContent).toMatchObject({
    id: citizen.user.id,
    citizen: { id: citizen.entity.id, handle: "mcp-nutzer" },
    role: "user",
    client: { admin_mode: false },
  });

  // The client SDK has no method for the extension
  const response = await postMcpEndpoint(
    request,
    stack,
    modernMcpRequest("skills/list"),
    accessToken,
  );
  expect(response.status()).toBe(200);
  const { result: skillsResult } =
    (await response.json()) as SkillsListResponse;
  const overview = skillsResult.skills.find(
    (skill) => skill.uri === "skill://sam-overview/SKILL.md",
  );
  expect(overview?.frontmatter.name).toBe("sam-overview");
  for (const { uri, size } of overview?.resources ?? [])
    expect(
      new TextEncoder().encode(await client.readResourceText(uri)).byteLength,
    ).toBe(size);

  const legacyResponse = await postMcpEndpoint(
    request,
    stack,
    LEGACY_INITIALIZE_REQUEST,
    accessToken,
  );
  expect(legacyResponse.status()).toBe(400);
  const legacyBody = (await legacyResponse.json()) as JsonRpcErrorResponse;
  expect(legacyBody.error.code).toBe(UNSUPPORTED_PROTOCOL_VERSION_ERROR_CODE);
});

test("the kill switch takes only the MCP server offline", async ({
  prisma,
  request,
  stack,
  stackFlagScope,
  authorizeMcpClient,
}) => {
  test.setTimeout(KILL_SWITCH_TEST_TIMEOUT);

  const citizen = await createMcpCitizen(prisma, { handle: "mcp-notaus" });
  const { accessToken } = await authorizeMcpClient(citizen.user);
  const readAvailability = async () => ({
    mcpServer: (
      await postMcpEndpoint(
        request,
        stack,
        modernMcpRequest("tools/list"),
        accessToken,
      )
    ).status(),
    // The resource of the Remote Control Program has its own kill switch
    connectionToken: (
      await requestConnectionToken(request, stack, "unknown", "unknown")
    ).status,
  });
  const available = { mcpServer: 200, connectionToken: 401 };

  await expectFlagPropagation.poll(readAvailability).toEqual(available);
  try {
    await setUnleashFlag(
      KillSwitchUnleashFlag.DisableMcpServer,
      true,
      stackFlagScope,
    );
    await expectFlagPropagation
      .poll(readAvailability)
      .toEqual({ ...available, mcpServer: 503 });
  } finally {
    await setUnleashFlag(
      KillSwitchUnleashFlag.DisableMcpServer,
      false,
      stackFlagScope,
    );
    // The next test of this worker must not get the flag from a cache
    await expectFlagPropagation.poll(readAvailability).toEqual(available);
  }
});
