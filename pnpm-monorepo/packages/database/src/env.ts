import * as z from "zod";

const schema = z.object({
  NODE_ENV: z
    .union([
      z.literal("development"),
      z.literal("test"),
      z.literal("production"),
    ])
    .default("development"),
  DATABASE_URL: z
    .string()
    .default("postgresql://postgres:admin@localhost:5432/db"),
  /** Maximum number of connections of one process */
  DATABASE_POOL_SIZE: z.preprocess(
    (value) => value || undefined,
    z.coerce.number().int().positive().default(10),
  ),
});

export const env =
  process.env.SKIP_VALIDATION === "1"
    ? ({ ...process.env } as unknown as z.infer<typeof schema>)
    : schema.parse(process.env);
