import * as z from "zod";

/** The same minimum as in the app */
const MINIMUM_CREDENTIAL_LENGTH = 32;

/**
 * For each secret that the service sends as a header. The error of `fetch()`
 * for a different character has the full value.
 */
const headerSecretSchema = z
  .string()
  .regex(/^[\x21-\x7e]+$/, "must have only visible ASCII characters");

const publicUrlSchema = z.url({
  protocol: /^https?$/,
  // Else a refinement parses a value that is not a URL
  abort: true,
});

const LOOPBACK_HOSTNAMES: readonly string[] = [
  "localhost",
  "127.0.0.1",
  "[::1]",
];

/**
 * One DNS label, for example the name of a service in a Docker network. No
 * host on the internet has such a name. Excludes IP addresses.
 */
const SINGLE_LABEL_HOSTNAME = /^[a-z0-9-]+$/;

const isEncryptedOrLoopbackUrl = (value: string) => {
  const { protocol, hostname } = new URL(value);
  return protocol === "https:" || LOOPBACK_HOSTNAMES.includes(hostname);
};

const isEncryptedOrInternalUrl = (value: string) =>
  isEncryptedOrLoopbackUrl(value) ||
  SINGLE_LABEL_HOSTNAME.test(new URL(value).hostname);

/**
 * For an endpoint that gets credentials or protected content, or that gives
 * the keys of the tokens. It can be on a private network.
 */
const internalUrlSchema = publicUrlSchema.refine(
  isEncryptedOrInternalUrl,
  "must use https unless it is loopback or a host name without a dot",
);

/**
 * A variable that the app also has gets the same value here. Its description is
 * in `src/env.ts` of the app.
 */
const schema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(5230),
  /** The database of the app */
  DATABASE_URL: z.string().min(1),
  /** The base URL of the app, exactly as the app sees it */
  APP_BASE_URL: publicUrlSchema,
  /**
   * The public address of this service, without a path. The address of the MCP
   * server, the audience of its access tokens and the files for AI agents have
   * it.
   */
  API_PUBLIC_URL: publicUrlSchema,
  /**
   * The public address of the authentication service, without a path: the
   * issuer of the access tokens
   */
  AUTH_PUBLIC_URL: publicUrlSchema,
  /**
   * The JSON Web Key Set of the authentication service, for example on a
   * private network. The default is `<AUTH_PUBLIC_URL>/.well-known/jwks.json`.
   */
  AUTH_JWKS_URL: z.optional(internalUrlSchema),
  /**
   * The secret that the app sends with each request. The app has the same
   * value.
   */
  API_SERVICE_CREDENTIAL: headerSecretSchema.min(MINIMUM_CREDENTIAL_LENGTH),
  /** Without these values, the service sends no notifications */
  AWS_ACCESS_KEY_ID: z.optional(z.string().min(1)),
  AWS_SECRET_ACCESS_KEY: z.optional(z.string().min(1)),
  AWS_EVENT_BUS_ARN: z.optional(z.string().min(1)),
  /** Signs the connection tokens of the relay service and the requests to it */
  EMBED_JWT_PRIVATE_KEY: z.optional(z.string().min(1)),
  RELAY_URL: z.optional(z.url({ protocol: /^wss?$/ })),
  RELAY_INTERNAL_URL: z.optional(internalUrlSchema),
  DISCORD_GUILD_ID: z.string().min(1),
  DISCORD_TOKEN: headerSecretSchema,
  DISCORD_API_BASE_URL: publicUrlSchema
    .refine(isEncryptedOrLoopbackUrl, "must use https unless it is loopback")
    .default("https://discord.com/api/v10"),
  S3_ACCOUNT_ID: z.optional(z.string().min(1)),
  S3_ENDPOINT: z.optional(publicUrlSchema),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  S3_BUCKET_NAME: z.string().min(1),
  S3_PUBLIC_URL: z.string().min(1),
  PUSHER_CHANNELS_APP_ID: z.string().min(1).default("app-id"),
  PUSHER_CHANNELS_APP_KEY: z.string().min(1).default("app-key"),
  PUSHER_CHANNELS_APP_SECRET: z.string().min(1).default("app-secret"),
  PUSHER_CHANNELS_HOST: z.string().min(1).default("localhost"),
  PUSHER_CHANNELS_PORT: z.coerce.number().int().positive().default(6001),
  PUSHER_CHANNELS_SECURE_PORT: z.optional(z.coerce.number().int().positive()),
  PUSHER_CHANNELS_INTERNAL_URL: z.optional(internalUrlSchema),
  COLLAB_JWT_SECRET: z.optional(z.string().min(1)),
  COLLAB_URL: z.optional(z.url({ protocol: /^wss?$/ })),
  COLLAB_INTERNAL_URL: z.optional(internalUrlSchema),
  MEILISEARCH_URL: z.optional(internalUrlSchema),
  MEILISEARCH_SEARCH_KEY: z.optional(headerSecretSchema),
  MEILISEARCH_INDEX_PREFIX: z.optional(z.string().regex(/^\w+$/)),
  MEILISEARCH_DISABLE_MEANING: z.optional(z.literal("1")),
  UNLEASH_SERVER_API_URL: z.optional(internalUrlSchema),
  UNLEASH_SERVER_API_TOKEN: z.optional(headerSecretSchema),
  UNLEASH_REVALIDATE_SECONDS: z.coerce.number().int().positive().default(30),
  /** The Playwright stack sets the app name of each worker */
  UNLEASH_APP_NAME: z.string().min(1).default("sam-api"),
  RELEASE_NUMBER: z.optional(z.coerce.number().int().positive()),
  COMMIT_SHA: z.optional(z.string().min(1)),
  /** Without the endpoint, the service exports no traces */
  OTEL_EXPORTER_OTLP_ENDPOINT: z.optional(z.url()),
  OTEL_SERVICE_NAME: z.string().min(1).default("sam-api"),
});

export type ApiEnvironment = z.infer<typeof schema>;

/** A variable with an empty value is not set, like in the app */
export const parseApiEnvironment = (environment: NodeJS.ProcessEnv) =>
  schema.parse(
    Object.fromEntries(
      Object.entries(environment).filter(([, value]) => value !== ""),
    ),
  );
