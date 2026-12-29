import fastify from "fastify";
import { expect, test } from "vitest";
import { registerZone, requireZones, Zone } from "./zones.js";

test("a route needs a zone", async () => {
  const server = fastify();
  requireZones(server);
  await registerZone(server, Zone.Public, (zone) => {
    zone.get("/in-zone", () => "");
    zone.register(async (scope) => {
      scope.get("/in-scope-of-zone", () => "");
    });
  });

  expect(() => server.get("/without-zone", () => "")).toThrow(
    "The route /without-zone is in no zone",
  );
  await server.ready();
});
