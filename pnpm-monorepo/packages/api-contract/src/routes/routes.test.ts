import { expect, test } from "vitest";
import * as z from "zod";
import { HttpMethod, type ApiRoute } from "./apiRoute.js";
import * as contract from "./index.js";

const routes = Object.values<unknown>(contract).filter(
  (value): value is ApiRoute =>
    typeof value === "object" && value !== null && "operationId" in value,
);

const containsStrictObject = (schema: z.ZodType) =>
  JSON.stringify(z.toJSONSchema(schema, { io: "input" })).includes(
    '"additionalProperties":false',
  );

test("the operation ids are unique", () => {
  const operationIds = routes.map(({ operationId }) => operationId);

  // Makes sure that the filter still finds the routes
  expect(operationIds).toContain("list_penalty_entries");
  expect(new Set(operationIds).size).toBe(operationIds.length);
});

test.each(routes)(
  "$operationId follows the rules of a route",
  ({ method, path, params, body, response }) => {
    const pathParameters = Array.from(
      path.matchAll(/:(\w+)/g),
      (match) => match[1],
    );
    expect(Object.keys(params?.shape ?? {}).sort()).toEqual(
      pathParameters.sort(),
    );

    // `fetch()` sends no body with GET
    if (method === HttpMethod.Get) expect(body).toBeUndefined();

    // The client must ignore a new field of a newer service
    expect(containsStrictObject(response)).toBe(false);
  },
);
