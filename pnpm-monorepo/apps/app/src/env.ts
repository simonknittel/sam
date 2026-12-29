// The installation loads this file before it builds the workspace packages
// (`next typegen` reads next.config.ts). Thus, do not import them here.
import { createEnv } from "@t3-oss/env-nextjs";
import * as z from "zod/mini";

const LOOPBACK_HOSTNAMES: readonly string[] = ["localhost", "127.0.0.1", "::1"];

const isLoopbackHostname = (hostname: string) =>
  LOOPBACK_HOSTNAMES.includes(hostname.replace(/^\[|\]$/g, ""));

/** For endpoints that the app sends credentials to */
const isEncryptedOrLoopbackUrl = (value: string) => {
  const { protocol, hostname } = new URL(value);
  return protocol === "https:" || isLoopbackHostname(hostname);
};

/**
 * One DNS label, for example the name of a service in a Docker network. No
 * host on the internet has such a name. Excludes IP addresses.
 */
const SINGLE_LABEL_HOSTNAME = /^[a-z0-9-]+$/;

/**
 * For endpoints that the app sends credentials or protected content to, also
 * on a private network
 */
const isEncryptedOrInternalUrl = (value: string) => {
  const { protocol, hostname } = new URL(value);
  return (
    protocol === "https:" ||
    isLoopbackHostname(hostname) ||
    SINGLE_LABEL_HOSTNAME.test(hostname)
  );
};

const internalUrlSchema = z
  .url({ protocol: /^https?$/ })
  .check(
    z.refine(
      isEncryptedOrInternalUrl,
      "must use https unless it is loopback or a host name without a dot",
    ),
  );

/**
 * No default in production: the emails, the logins and the tokens would
 * contain a wrong address
 */
const baseUrlSchema =
  process.env.NODE_ENV === "production"
    ? z.url()
    : z._default(z.url(), "http://localhost:3000");

/**
 * The same rules as in the API service. The credential is a header: for a
 * line break in it, `fetch()` puts the full value into its error message.
 */
const apiServiceCredentialSchema = z
  .string()
  .check(
    z.minLength(32),
    z.regex(/^[\x21-\x7e]+$/, "must have only visible ASCII characters"),
  );

const isOriginUrl = (value: string) => {
  const { username, password, pathname, search, hash } = new URL(value);
  return !username && !password && pathname === "/" && !search && !hash;
};

const originUrlSchema = z
  .url({ protocol: /^https?$/ })
  .check(
    z.refine(isEncryptedOrLoopbackUrl, "must use https unless it is loopback"),
    z.refine(
      isOriginUrl,
      "must be an origin, without a path, a query, a fragment or user information",
    ),
  );

/**
 * The server reads all settings when it starts, thus one build works for each
 * environment. Give a setting to the browser through the props of a server
 * component, or through getBrowserSettings.ts. Do not add a `NEXT_PUBLIC_` variable: the build
 * writes its value into the code.
 */
export const env = createEnv({
  server: {
    /** Public address of the app, without a path */
    APP_BASE_URL: baseUrlSchema,
    DATABASE_URL: z._default(
      z.url(),
      "postgresql://postgres:admin@localhost:5432/db",
    ),
    NODE_ENV: z.enum(["development", "test", "production"]),
    NEXTAUTH_SECRET:
      process.env.NODE_ENV === "production"
        ? z.string().check(z.minLength(1))
        : z.optional(z.string().check(z.minLength(1))),
    /**
     * The same address as APP_BASE_URL. NextAuth also reads this variable
     * without this module, thus the app cannot take it from APP_BASE_URL.
     */
    NEXTAUTH_URL: baseUrlSchema,
    DISCORD_CLIENT_ID: z.string(),
    DISCORD_CLIENT_SECRET: z.string(),
    DISCORD_GUILD_ID: z.string(),
    /**
     * Publishing events to Discord needs specific guild permissions of the bot
     * (see docs/development/setup-local-machine.md). No OAuth2 scope lets a user token
     * manage guild scheduled events, so this always acts as the bot.
     */
    DISCORD_TOKEN: z.string(),
    /**
     * Without a trailing slash. Only overridden by the Playwright stack, which
     * points it at a dead port so creating an organization never leaves the
     * machine.
     */
    RSI_BASE_URL: z._default(z.url(), "https://robertsspaceindustries.com"),
    /**
     * Without a trailing slash. Only overridden by the Playwright stack (mock
     * server). Plain HTTP is refused unless it points at the local machine:
     * every request carries the bot token.
     */
    DISCORD_API_BASE_URL: z._default(
      z
        .url()
        .check(
          z.refine(
            isEncryptedOrLoopbackUrl,
            "must use https unless it is loopback",
          ),
        ),
      "https://discord.com/api/v10",
    ),
    /** Cloudflare R2, only when S3_ENDPOINT is unset */
    S3_ACCOUNT_ID: z.optional(z.string()),
    /**
     * Explicit endpoint of any S3-compatible provider (e.g. the local
     * RustFS container from compose.yml). Requests use path-style
     * addressing when set. Takes precedence over S3_ACCOUNT_ID.
     */
    S3_ENDPOINT: z.optional(z.url()),
    S3_ACCESS_KEY_ID: z.string(),
    S3_SECRET_ACCESS_KEY: z.string(),
    S3_BUCKET_NAME: z.string(),
    /** See PUSHER_CHANNELS_INTERNAL_URL */
    UNLEASH_SERVER_API_URL: z.optional(internalUrlSchema),
    UNLEASH_SERVER_API_TOKEN: z.optional(z.string()),
    /**
     * Only overridden by the Playwright stack, to pick up a toggled flag
     * without waiting out the production window.
     */
    UNLEASH_REVALIDATE_SECONDS: z._default(
      z.coerce.number().check(z.int(), z.positive()),
      30,
    ),
    /**
     * Number of the production release (Git tag `release-<number>`) and its
     * commit. The Release workflow sets them.
     */
    RELEASE_NUMBER: z.optional(z.coerce.number().check(z.int(), z.positive())),
    COMMIT_SHA: z.optional(z.string()),
    /** AWS_PROFILE=sam-test terraform output access_key_app */
    AWS_ACCESS_KEY_ID: z.optional(z.string()),
    /** AWS_PROFILE=sam-test terraform output secret_access_key_app */
    AWS_SECRET_ACCESS_KEY: z.optional(z.string()),
    /** AWS_PROFILE=sam-test terraform output event_bus_arn */
    AWS_EVENT_BUS_ARN: z.optional(z.string()),
    /** See PUSHER_CHANNELS_INTERNAL_URL */
    OPENAI_BASE_URL: z.optional(internalUrlSchema),
    OPENAI_API_KEY: z.optional(z.string()),
    OPENAI_EXTRA_API_KEY: z.optional(z.string()),
    ENABLE_INSTRUMENTATION: z.optional(z.string()),
    /** The spans go as protobuf over HTTP (see instrumentation.node.ts) */
    OTEL_EXPORTER_OTLP_PROTOCOL: z.optional(z.literal("http/protobuf")),
    OTEL_EXPORTER_OTLP_ENDPOINT: z.optional(z.string()),
    /** Pusher Channels (or any other Pusher Channels-compatible provider like Soketi) */
    PUSHER_CHANNELS_APP_ID: z._default(z.string(), "app-id"),
    PUSHER_CHANNELS_APP_KEY: z._default(z.string(), "app-key"),
    PUSHER_CHANNELS_APP_SECRET: z._default(z.string(), "app-secret"),
    PUSHER_CHANNELS_HOST: z._default(z.string(), "localhost"),
    PUSHER_CHANNELS_PORT: z._default(z.coerce.number(), 6001),
    PUSHER_CHANNELS_SECURE_PORT: z.optional(z.coerce.number()),
    /**
     * Address for the requests of the server, for example on a private
     * network. If unset, the server uses the address of the browser. Plain
     * HTTP only to the local machine or to a host name without a dot, for
     * example a service in a Docker network.
     */
    PUSHER_CHANNELS_INTERNAL_URL: z.optional(internalUrlSchema),
    /**
     * Public base of the uploads bucket: either a bare host (e.g. an R2
     * public bucket domain — https is implied and the upload id is the sole
     * path segment) or a full base URL incl. scheme, port and bucket path
     * for providers without per-bucket domains (e.g. the local RustFS
     * container, http://localhost:9000/uploads).
     */
    S3_PUBLIC_URL: z.string(),
    /**
     * Address of the API service (apps/api), without a path. Each request
     * carries the session token of the user.
     */
    API_URL:
      process.env.NODE_ENV === "production"
        ? internalUrlSchema
        : z._default(internalUrlSchema, "http://localhost:5230"),
    /** The public addresses of the API service and of the login service */
    API_PUBLIC_URL:
      process.env.NODE_ENV === "production"
        ? originUrlSchema
        : z._default(originUrlSchema, "http://localhost:5230"),
    AUTH_PUBLIC_URL:
      process.env.NODE_ENV === "production"
        ? originUrlSchema
        : z._default(originUrlSchema, "http://localhost:5240"),
    /**
     * Shared secret with the API service. It identifies the app, see
     * docs/development/setup-test-and-production.md
     */
    API_SERVICE_CREDENTIAL:
      process.env.NODE_ENV === "production"
        ? apiServiceCredentialSchema
        : z._default(
            apiServiceCredentialSchema,
            "insecure-dev-api-service-credential",
          ),
    /**
     * Shared secret with the wiki collab server (apps/collab). The wiki is
     * read-only if unset.
     */
    COLLAB_JWT_SECRET: z.optional(z.string()),
    /**
     * WebSocket URL of the wiki collab server (apps/collab). The wiki is
     * read-only if unset.
     */
    COLLAB_URL: z.optional(z.url({ protocol: /^wss?$/ })),
    /** See PUSHER_CHANNELS_INTERNAL_URL */
    COLLAB_INTERNAL_URL: z.optional(internalUrlSchema),
    /**
     * WebSocket URL of the relay service of the Remote Control Program
     * (apps/relay), for example wss://sam-relay.example.com. The browser
     * runtime receives it with its connection token. If unset, the browser
     * runtime works only on the machine. The relay service verifies the
     * tokens of the app with /.well-known/jwks.json (see
     * docs/development/setup-local-machine.md#embedded-app-authentication for the key).
     */
    RELAY_URL: z.optional(z.url({ protocol: /^wss?$/ })),
    /** See PUSHER_CHANNELS_INTERNAL_URL */
    RELAY_INTERNAL_URL: z.optional(internalUrlSchema),
    /**
     * The search index (Meilisearch). The searches of the app show an error if
     * the URL or the key is unset. Plain HTTP only to the local machine or to
     * a host name without a dot: the answers contain content with permissions.
     */
    MEILISEARCH_URL: z.optional(internalUrlSchema),
    /** An API key that can only search */
    MEILISEARCH_SEARCH_KEY: z.optional(z.string()),
    /** Several databases can share one Meilisearch, each with its own prefix */
    MEILISEARCH_INDEX_PREFIX: z.optional(z.string().check(z.regex(/^\w+$/))),
    /**
     * Turns off the hits by meaning, for a Meilisearch without the language
     * model (see docs/development/setup-local-machine.md#search-meilisearch)
     */
    MEILISEARCH_DISABLE_MEANING: z.optional(z.enum(["1"])),
    /**
     * Base64-encoded PKCS#8 PEM of an ES256 (P-256) private key. It signs the
     * embed tokens and the MCP access tokens, and both are disabled if unset.
     * For the generation and the reason for one key per environment, see
     * docs/development/setup-local-machine.md.
     */
    EMBED_JWT_PRIVATE_KEY: z.optional(z.string()),
    /**
     * Origin of the Grafana of /app/statistics (see
     * docs/development/setup-local-machine.md). The page shows a note if unset.
     *
     * The frame URL carries the token, thus plain HTTP is refused unless it
     * points at the local machine. A path is refused, because the page replaces
     * it with the path of the dashboard. User information is refused, because
     * each viewer would see it in the frame URL.
     */
    STATISTICS_GRAFANA_URL: z.optional(originUrlSchema),
    /**
     * Only for the Playwright stack. Never set it in a deployment: it weakens
     * the SSRF protection of the document fetch (see docs/architecture/mcp-server.md).
     */
    OAUTH_ALLOW_INSECURE_LOOPBACK_CLIENT_IDS: z.optional(z.enum(["1"])),
    CARE_BEAR_SHOOTER_BUILD_URL: z.optional(z.url()),
    DOWNLOADS_BASE_URL: z.optional(z.url()),
    DOWNLOADS_BASE_URL_2: z.optional(z.url()),
    /** npx web-push generate-vapid-keys */
    PUBLIC_VAPID_KEY: z.optional(z.string()),
    /** The app does not track the visits if unset */
    PLAUSIBLE_ENDPOINT: z.optional(z.url()),
  },

  experimental__runtimeEnv: {},

  emptyStringAsUndefined: true,

  skipValidation: process.env.SKIP_VALIDATION === "1",
});
