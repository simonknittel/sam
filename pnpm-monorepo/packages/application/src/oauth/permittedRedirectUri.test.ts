import { expect, test } from "vitest";
import { isPermittedRedirectUri } from "./permittedRedirectUri.js";

test("permits https, loopback http and private-use schemes", () => {
  expect(isPermittedRedirectUri("https://claude.ai/callback")).toBe(true);
  expect(isPermittedRedirectUri("http://[::1]:8080/callback")).toBe(true);
  expect(isPermittedRedirectUri("com.example.app:/callback")).toBe(true);
});

test("refuses schemes that can run code or leak the code", () => {
  expect(isPermittedRedirectUri("javascript:alert(1)")).toBe(false);
  expect(isPermittedRedirectUri("data:text/html,x")).toBe(false);
  expect(isPermittedRedirectUri("http://example.com/callback")).toBe(false);
  expect(isPermittedRedirectUri("https://claude.ai/callback#x")).toBe(false);
});
