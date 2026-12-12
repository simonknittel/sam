import { BriefingAudienceKind } from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import { getEventWikiReadAudienceLabel } from "./wikiReadAudienceLabel";

const positionNameOf = (positionId: string) =>
  positionId === "marine" ? "Marine" : undefined;

describe("event wiki read audience label", () => {
  test("the audience all reads as everybody", () => {
    expect(
      getEventWikiReadAudienceLabel(
        { kind: BriefingAudienceKind.All, positionId: null },
        positionNameOf,
      ),
    ).toBe("alle");
  });

  test("a position that no longer exists leaves the group nameless", () => {
    expect(
      getEventWikiReadAudienceLabel(
        { kind: BriefingAudienceKind.Position, positionId: "deleted" },
        positionNameOf,
      ),
    ).toBe("Aufstellung");
    expect(
      getEventWikiReadAudienceLabel(
        { kind: BriefingAudienceKind.Position, positionId: null },
        positionNameOf,
      ),
    ).toBe("Aufstellung");
  });

  test("a leftover INHERIT reads as managers only, like in the resolver", () => {
    expect(
      getEventWikiReadAudienceLabel(
        { kind: BriefingAudienceKind.Inherit, positionId: null },
        positionNameOf,
      ),
    ).toBe("Event-Manager");
  });
});
