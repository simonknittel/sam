import { describe, expect, test } from "vitest";
import { isCatalogPermissionString } from "../permissions/permissionCatalog.js";
import {
  BRIEFING_PAGE_ACCESS,
  EVENT_ACCESS,
  EVENT_TEMPLATE_ACCESS,
  FLOW_ACCESS,
  GAME_MFD_DASHBOARD_ACCESS,
  TASK_ACCESS,
  WIKI_PAGE_ACCESS,
  type AccessPermission,
} from "./accessItemKind.js";

const toPermissionString = ({ resource, operation }: AccessPermission) =>
  `${resource};${operation}`;

describe("access item kind configurations", () => {
  test("the override and share permissions are permissions of the role page", () => {
    for (const { overridePermission, sharePermission } of [
      EVENT_TEMPLATE_ACCESS,
      WIKI_PAGE_ACCESS,
      BRIEFING_PAGE_ACCESS,
      EVENT_ACCESS,
      TASK_ACCESS,
      FLOW_ACCESS,
      GAME_MFD_DASHBOARD_ACCESS,
    ]) {
      expect(
        isCatalogPermissionString(toPermissionString(overridePermission)),
      ).toBe(true);
      if (sharePermission)
        expect(
          isCatalogPermissionString(toPermissionString(sharePermission)),
        ).toBe(true);
    }
  });
});
