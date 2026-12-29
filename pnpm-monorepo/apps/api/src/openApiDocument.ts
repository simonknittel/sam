import fastifySwagger from "@fastify/swagger";
import { ApiSurface, problemSchema } from "@sam-monorepo/api-contract/routes";
import type { FastifyInstance } from "fastify";
import {
  createJsonSchemaTransform,
  createJsonSchemaTransformObject,
} from "fastify-type-provider-zod";
import * as z from "zod";

export const OPEN_API_PATH = `${ApiSurface.Public}/openapi.json`;

const SECURITY_SCHEME = "session";

/**
 * The schemas that the document has one time, as a component. Not in the
 * global registry of Zod, because the MCP tools use it too.
 */
const schemaRegistry = z.registry<{ id: string }>();
schemaRegistry.add(problemSchema, { id: "Problem" });

const jsonSchemaOptions: Parameters<typeof createJsonSchemaTransform>[0] = {
  schemaRegistry,
  zodToJsonConfig: {
    override: ({ jsonSchema }) => {
      // A client must ignore a field that it does not know, because `/v1`
      // gets new fields
      delete jsonSchema.additionalProperties;
      // The format says the same as the long pattern of Zod
      if (jsonSchema.format === "date-time") delete jsonSchema.pattern;
    },
  },
};

const transform = createJsonSchemaTransform(jsonSchemaOptions);

/** Collects the routes of `/v1`. Register it before the routes. */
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
    transformObject: createJsonSchemaTransformObject(jsonSchemaOptions),
  });
};

/** The proxy does not publish the path */
export const registerOpenApiRoute = (server: FastifyInstance) => {
  server.get(OPEN_API_PATH, { schema: { hide: true } }, async () =>
    server.swagger(),
  );
};
