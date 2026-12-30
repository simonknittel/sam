import type { FastifyInstance } from "fastify";

export enum Zone {
  /**
   * The routes of the contract (`/v1` and `/internal`) for the hosts of this
   * repository. Each request needs the service credential and the session token
   * of a user. The errors are problem details.
   */
  FirstParty = "first_party",
  /**
   * The paths that need no service credential. A path with protected data has
   * its own check of an access token. The errors have the format of OAuth.
   */
  Public = "public",
}

declare module "fastify" {
  interface FastifyInstance {
    /** Also in the scopes inside of the zone */
    readonly zone?: Zone;
  }
}

/** A route outside of the zones stops the start of the service */
export const requireZones = (server: FastifyInstance) => {
  server.addHook("onRoute", function ({ url }) {
    if (!this.zone) throw new Error(`The route ${url} is in no zone`);
  });
};

export const registerZone = (
  server: FastifyInstance,
  zone: Zone,
  registerRoutes: (scope: FastifyInstance) => void,
) =>
  server.register(async (scope) => {
    scope.decorate("zone", zone);
    registerRoutes(scope);
  });
