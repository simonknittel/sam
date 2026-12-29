import { expect, test } from "vitest";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "./errors.js";
import { problemSchema, toErrorOfProblem, toProblem } from "./problem.js";

test.each([
  new ForbiddenError("The permission is missing"),
  new NotFoundError("The entry does not exist"),
  new ConflictError("The citizen is deleted"),
  new ValidationError("Two rows are not valid", {
    details: ["Row 1: no name", "Row 2: no name"],
  }),
])("a $name arrives as the same error", (error) => {
  const transferred = problemSchema.parse(
    JSON.parse(JSON.stringify(toProblem(error))),
  );
  const received = toErrorOfProblem(transferred);

  expect(received).toBeInstanceOf(error.constructor);
  expect(received).toEqual(error);
});

test("an unknown error is no problem of a use case", () => {
  expect(toProblem(new Error("connection string"))).toBeNull();
});
