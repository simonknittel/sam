import { expect, test } from "vitest";
import { startApi } from "../test/apiHarness.js";
import { OPEN_API_PATH } from "./openApiDocument.js";

/**
 * The committed document shows each change of the public API in the diff. After
 * an intended change, run the test with `--update`.
 */
test("the committed OpenAPI document agrees with the routes", async () => {
  const { server } = await startApi();
  const response = await server.inject(OPEN_API_PATH);
  await server.close();

  const document = response.json<{ paths: Record<string, unknown> }>();
  expect(
    Object.keys(document.paths).filter((path) => !path.startsWith("/v1/")),
  ).toEqual([]);
  await expect(`${JSON.stringify(document, null, 2)}\n`).toMatchFileSnapshot(
    "../openapi/v1.json",
  );
});
