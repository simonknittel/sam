import * as z from "zod";

export { dateTimeOutputSchema } from "@sam-monorepo/api-contract";

export const citizenReferenceSchema = z.strictObject({
  id: z.string(),
  handle: z
    .string()
    .nullable()
    .describe(
      "Display text. It can change and it does not identify the citizen.",
    ),
});

export const eventReferenceSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
});
