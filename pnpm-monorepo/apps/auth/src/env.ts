import * as z from "zod";

const MINIMUM_COOKIE_KEY_LENGTH = 32;

const originSchema = z
  .url({ protocol: /^https?$/ })
  .refine((value) => new URL(value).origin === value.replace(/\/$/, ""), {
    message: "must have only the scheme, the host and the port",
  });

/** For the rotation of a secret: the first value is the current one */
const createSecretListSchema = (minimumLength: number) =>
  z
    .string()
    .transform((value) => value.split(",").map((secret) => secret.trim()))
    // Not an array schema: its error could have a value
    .refine((secrets) => secrets.every((s) => s.length >= minimumLength), {
      message: `must be a list of values with at least ${minimumLength} characters`,
    });

const schema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(5240),
  /** The database of the app */
  DATABASE_URL: z.string().min(1),
  /** The public addresses of the app, of this service and of the API service */
  APP_BASE_URL: originSchema,
  AUTH_PUBLIC_URL: originSchema,
  API_PUBLIC_URL: originSchema,
  /**
   * EC P-256 private keys (PKCS#8 PEM in base64), separated with commas. The
   * first key signs, and the key set has all public keys.
   */
  AUTH_SIGNING_KEYS: createSecretListSchema(1),
  /** The keys that sign the cookies, separated with commas */
  AUTH_COOKIE_KEYS: createSecretListSchema(MINIMUM_COOKIE_KEY_LENGTH),
  /** The Discord application of the login, the same as in the app */
  DISCORD_CLIENT_ID: z.string().min(1),
  DISCORD_CLIENT_SECRET: z.string().min(1),
  DISCORD_GUILD_ID: z.string().min(1),
  DISCORD_API_BASE_URL: z.url().default("https://discord.com/api/v10"),
  DISCORD_AUTHORIZATION_URL: z
    .url()
    .default("https://discord.com/oauth2/authorize"),
  /** Without these values, the kill switches are off */
  UNLEASH_SERVER_API_URL: z.optional(z.url()),
  UNLEASH_SERVER_API_TOKEN: z.optional(z.string().min(1)),
  /** The tests give each worker its own app name */
  UNLEASH_APP_NAME: z.string().min(1).default("sam-auth"),
  UNLEASH_REVALIDATE_SECONDS: z.coerce.number().positive().default(30),
  /** Without the endpoint, the service exports no traces */
  OTEL_EXPORTER_OTLP_ENDPOINT: z.optional(z.url()),
  OTEL_SERVICE_NAME: z.string().min(1).default("sam-auth"),
});

export type AuthEnvironment = z.infer<typeof schema>;

export const parseAuthEnvironment = (environment: NodeJS.ProcessEnv) =>
  schema.parse(environment);
