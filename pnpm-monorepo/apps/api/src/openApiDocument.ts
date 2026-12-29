import fastifySwagger from "@fastify/swagger";
import { ApiSurface } from "@sam-monorepo/api-contract/routes";
import type { FastifyInstance } from "fastify";
import { createJsonSchemaTransform } from "fastify-type-provider-zod";

export const OPEN_API_PATH = `${ApiSurface.Public}/openapi.json`;

const SECURITY_SCHEME = "session";

const transform = createJsonSchemaTransform({
  zodToJsonConfig: {
    override: ({ jsonSchema }) => {
      // A client must ignore a field that it does not know, because `/v1`
      // gets new fields
      delete jsonSchema.additionalProperties;
      // The format says the same as the long pattern of Zod
      if (jsonSchema.format === "date-time") delete jsonSchema.pattern;
    },
  },
});

/** The OpenAPI document of the public routes. Register it before the routes. */
export const registerOpenApiDocument = async (server: FastifyInstance) => {
  await server.register(fastifySwagger, {
    openapi: {
      openapi: "3.1.0",
      info: {
        title: "SAM API",
        description:
          "The API of the Sinister Administration Module. New endpoints, optional parameters, fields and enum values can come at any time: ignore what you do not know.",
        version: "1",
      },
      components: {
        securitySchemes: {
          [SECURITY_SCHEME]: { type: "http", scheme: "bearer" },
        },
      },
      security: [{ [SECURITY_SCHEME]: [] }],
    },
    transform: (document) =>
      document.url.startsWith(`${ApiSurface.Public}/`)
        ? transform(document)
        : { schema: { hide: true }, url: document.url },
  });

  server.get(OPEN_API_PATH, { schema: { hide: true } }, async () =>
    server.swagger(),
  );
};
