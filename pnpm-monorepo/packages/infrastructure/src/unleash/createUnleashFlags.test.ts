import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test, vi } from "vitest";
import { createUnleashFlags } from "./createUnleashFlags.js";

const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };

test("a flag is off until Unleash answers, and then has the value of Unleash", async () => {
  const server = createServer((_request, response) => {
    response.setHeader("Content-Type", "application/json");
    response.end(
      JSON.stringify({
        version: 2,
        features: [
          { name: "Switch", enabled: true, strategies: [{ name: "default" }] },
        ],
      }),
    );
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const flags = createUnleashFlags({
    url: `http://localhost:${(server.address() as AddressInfo).port}/api`,
    token: "token",
    appName: "test",
    refreshIntervalMilliseconds: 60_000,
    log,
  });
  const listener = vi.fn();
  flags.subscribe(listener);

  try {
    expect(flags.isEnabled("Switch")).toBe(false);
    await expect(flags.waitUntilReady(4_000)).resolves.toBe(true);
    expect(flags.isEnabled("Switch")).toBe(true);
    expect(listener).toHaveBeenCalled();
  } finally {
    flags.close();
    server.close();
  }
});
