import * as z from "zod";

/** The same minimum as in the app */
const MINIMUM_CREDENTIAL_LENGTH = 32;

/** The credential is a header. The error for a different character has it. */
const HEADER_VALUE = /^[\x21-\x7e]+$/;

const schema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(5230),
  /** The database of the app */
  DATABASE_URL: z.string().min(1),
  /** The base URL of the app, exactly as the app sees it */
  APP_BASE_URL: z.url({ protocol: /^https?$/ }),
  /**
   * The secret that the app sends with each request. The app has the same
   * value.
   */
  API_SERVICE_CREDENTIAL: z
    .string()
    .min(MINIMUM_CREDENTIAL_LENGTH)
    .regex(HEADER_VALUE, "must have only visible ASCII characters"),
  /** Without these values, the service sends no notifications */
  AWS_ACCESS_KEY_ID: z.optional(z.string().min(1)),
  AWS_SECRET_ACCESS_KEY: z.optional(z.string().min(1)),
  AWS_EVENT_BUS_ARN: z.optional(z.string().min(1)),
  /** Without the endpoint, the service exports no traces */
  OTEL_EXPORTER_OTLP_ENDPOINT: z.optional(z.url()),
  OTEL_SERVICE_NAME: z.string().min(1).default("sam-api"),
});

export type ApiEnvironment = z.infer<typeof schema>;

export const parseApiEnvironment = (environment: NodeJS.ProcessEnv) =>
  schema.parse(environment);
