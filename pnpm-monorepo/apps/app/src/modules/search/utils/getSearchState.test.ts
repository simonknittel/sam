import { expect, test } from "vitest";
import { getSearchState, SearchStatus } from "./getSearchState";

const NO_ANSWER = { data: undefined, isError: false };
const FAILED = { data: undefined, isError: true };
const answerWith = (...ids: string[]) => ({
  data: { hits: ids.map((id) => ({ id })), durationMilliseconds: 5 },
  isError: false,
});
const termsOf = (current: string, exact = current, meaning = exact) => ({
  type: null,
  current,
  exact,
  meaning,
});

test("shows an item only one time, as an exact hit", () => {
  expect(
    getSearchState(
      termsOf("falke"),
      answerWith("a", "b"),
      answerWith("b", "c"),
    ),
  ).toMatchObject({
    status: SearchStatus.Success,
    exactHits: [{ id: "a" }, { id: "b" }],
    meaningHits: [{ id: "c" }],
    isComplete: true,
  });
});

test("never shows the hits of an earlier text", () => {
  expect(
    getSearchState(termsOf("falke", "falk"), answerWith("a"), answerWith("b")),
  ).toMatchObject({ status: SearchStatus.Loading, exactHits: [] });
  expect(
    getSearchState(
      termsOf("falke", "falke", "falk"),
      answerWith("a"),
      answerWith("b"),
    ),
  ).toMatchObject({
    status: SearchStatus.Success,
    meaningHits: [],
    isComplete: false,
  });
});

test("only an error of the exact search is an error", () => {
  expect(getSearchState(termsOf("falke"), FAILED, NO_ANSWER).status).toBe(
    SearchStatus.Error,
  );
  expect(
    getSearchState(termsOf("falke"), answerWith("a"), FAILED),
  ).toMatchObject({ status: SearchStatus.Success, isComplete: true });
});
