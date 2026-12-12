import { expect, test } from "vitest";
import { isInternalHref } from "./isInternalHref";

test.each([
  ["/app/tasks?status=open", true],
  ["#section", true],
  ["https://example.com/docs", false],
  ["//evil.example", false],
  ["/\\evil.example", false],
  ["javascript:alert(1)", false],
])("%s is internal: %s", (href, isInternal) => {
  expect(isInternalHref(href)).toBe(isInternal);
});
