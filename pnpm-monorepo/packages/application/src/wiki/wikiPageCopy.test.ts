import {
  AccessGranteeKind,
  AccessLevel,
  type AccessGrant,
} from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import { remapBriefingPositionGrants } from "./wikiPageCopy.js";

const positionGrant = (
  positionId: string | null,
  level: AccessLevel,
): AccessGrant => ({
  grantee: { kind: AccessGranteeKind.Position, positionId },
  level,
});

const POSITION_MAP = new Map([["template-position", "event-position"]]);

describe("remap briefing position grants", () => {
  test("points a position grant at the cloned position", () => {
    expect(
      remapBriefingPositionGrants(
        [positionGrant("template-position", AccessLevel.Edit)],
        POSITION_MAP,
      ),
    ).toEqual([positionGrant("event-position", AccessLevel.Edit)]);
  });

  test("keeps the grants of the other event groups", () => {
    const grants: AccessGrant[] = [
      {
        grantee: { kind: AccessGranteeKind.EventParticipants },
        level: AccessLevel.View,
      },
      {
        grantee: { kind: AccessGranteeKind.EventViewers },
        level: AccessLevel.View,
      },
    ];

    expect(remapBriefingPositionGrants(grants, POSITION_MAP)).toEqual(grants);
  });

  test("turns an unmapped position into a deleted position", () => {
    expect(
      remapBriefingPositionGrants(
        [positionGrant("gone", AccessLevel.View)],
        POSITION_MAP,
      ),
    ).toEqual([positionGrant(null, AccessLevel.View)]);
  });

  test("merges two grants that end on the same deleted position", () => {
    expect(
      remapBriefingPositionGrants(
        [
          positionGrant("gone", AccessLevel.View),
          positionGrant("also-gone", AccessLevel.Edit),
        ],
        POSITION_MAP,
      ),
    ).toEqual([positionGrant(null, AccessLevel.Edit)]);
  });
});
