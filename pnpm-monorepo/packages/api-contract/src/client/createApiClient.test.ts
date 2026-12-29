import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, expect, test } from "vitest";
import { listOwnOpenTasksRoute } from "../routes/taskRoutes.js";
import { createApiClient, type ApiClient } from "./createApiClient.js";

const TASK = {
  id: "task",
  title: "Fracht abholen",
  createdAt: "2026-06-15T10:00:00.000Z",
  completedAt: null,
  expiresAt: null,
  repeatable: 1,
  cancelledAt: null,
  deletedAt: null,
  assignments: [],
  _count: { completions: 0 },
};

let answer: { readonly status: number; readonly body: string } | null = null;

/** Without an answer, the server never answers */
const server = createServer((_request, response) => {
  if (answer) response.writeHead(answer.status).end(answer.body);
});

let client: ApiClient;

beforeAll(async () => {
  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  client = createApiClient({
    baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
    requestTimeoutMilliseconds: 300,
    getCredentials: async () => ({
      serviceCredential: "secret-credential",
      sessionToken: "secret-token",
      adminMode: false,
      assumedUserId: null,
    }),
  });
});

afterAll(() => {
  server.closeAllConnections();
  server.close();
});

test("ignores a field that only a newer service knows", async () => {
  answer = {
    status: 200,
    body: JSON.stringify({ tasks: [{ ...TASK, newField: 1 }], newField: 1 }),
  };

  await expect(client.request(listOwnOpenTasksRoute, {})).resolves.toEqual({
    tasks: [{ ...TASK, createdAt: new Date(TASK.createdAt) }],
  });
});

test.each([
  { name: "a timeout", givenAnswer: null, status: null },
  {
    name: "an answer that is not from the service",
    givenAnswer: { status: 502, body: "<html>Bad Gateway</html>" },
    status: 502,
  },
  {
    name: "an answer that does not agree with the contract",
    givenAnswer: { status: 200, body: '{"tasks":[{}]}' },
    status: 200,
  },
])(
  "gives an error without the credentials for $name",
  async ({ givenAnswer, status }) => {
    answer = givenAnswer;

    const error: unknown = await client
      .request(listOwnOpenTasksRoute, {})
      .catch((reason: unknown) => reason);

    expect(error).toMatchObject({ name: "ApiRequestError", status });
    expect(
      JSON.stringify(error, Object.getOwnPropertyNames(error)),
    ).not.toContain("secret");
  },
);
