import { expect, test } from "vitest";
import { isAllowedWebPushEndpointUrl } from "./isAllowedWebPushEndpointUrl.js";

test("the guard accepts the https endpoints of the push services and refuses http, IP literals and local or internal hosts", () => {
  for (const endpoint of [
    "https://fcm.googleapis.com/fcm/send/abc",
    "https://updates.push.services.mozilla.com/wpush/v2/abc",
  ])
    expect(isAllowedWebPushEndpointUrl(endpoint), endpoint).toBe(true);

  for (const endpoint of [
    "no url",
    "http://fcm.googleapis.com/fcm/send/abc",
    "https://169.254.169.254/latest/meta-data",
    // The URL parser writes this hexadecimal form as 127.0.0.1
    "https://0x7f000001/push",
    "https://[::1]/push",
    "https://localhost/push",
    "https://localhost./push",
    "https://push.localhost/push",
    "https://printer.local/push",
    "https://metadata.google.internal/computeMetadata/v1",
    "https://metadata.google.internal./computeMetadata/v1",
  ])
    expect(isAllowedWebPushEndpointUrl(endpoint), endpoint).toBe(false);
});
