import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { expect, test } from "vitest";
import { connectionTokenAnswerSchema } from "./connectionTokenAnswer.js";

interface ConnectionTokenAnswerCase {
  readonly description: string;
  readonly answer: unknown;
}

/** The shared test data in the root of the repository (see its `README.md`) */
const { cases } = JSON.parse(
  await readFile(
    join(
      import.meta.dirname,
      "..",
      "..",
      "..",
      "..",
      "..",
      "remote-control-program-fixtures",
      "connection-token-answers",
      "cases.json",
    ),
    { encoding: "utf8" },
  ),
) as { readonly cases: readonly ConnectionTokenAnswerCase[] };

// The schema removes an unknown field, thus the comparison also finds a field of a case that the schema does not have
test.each(cases)("$description", ({ answer }) => {
  expect(connectionTokenAnswerSchema.parse(answer)).toEqual(answer);
});
