import {
  SharingPopoverRuntimeTab,
  SharingPopoverTab,
} from "@/modules/remote-control-program/components/sharing-popover/SharingPopoverTab";
import { expect, test } from "vitest";
import { parseSharingPopoverUrl } from "./sharingPopoverUrl";

test.each([
  ["sharing-popover:grants", { tab: SharingPopoverTab.Grants }],
  [
    "sharing-popover:runtimes/browser",
    {
      tab: SharingPopoverTab.Runtimes,
      runtimeTab: SharingPopoverRuntimeTab.Browser,
    },
  ],
  ["sharing-popover:runtimes", null],
  ["sharing-popover:grants/browser", null],
  ["sharing-popover:unknown", null],
  ["/app/tasks", null],
])("parses %s", (url, location) => {
  expect(parseSharingPopoverUrl(url)).toEqual(location);
});
