import { WikiPageEventScope } from "@sam-monorepo/database/browser";
import { describe, expect, test } from "vitest";
import { getEventWikiReadAudienceLabel } from "./wikiReadAudienceLabel";

const positionNameOf = (positionId: string) =>
  positionId === "marine" ? "Marine" : undefined;

describe("event wiki read audience label", () => {
  test("the scope ALL reads as everybody", () => {
    expect(
      getEventWikiReadAudienceLabel(
        { scope: WikiPageEventScope.ALL, positionId: null },
        positionNameOf,
      ),
    ).toBe("alle");
  });

  test("a position that no longer exists leaves the group nameless", () => {
    expect(
      getEventWikiReadAudienceLabel(
        { scope: WikiPageEventScope.POSITION, positionId: "deleted" },
        positionNameOf,
      ),
    ).toBe("Aufstellung");
    expect(
      getEventWikiReadAudienceLabel(
        { scope: WikiPageEventScope.POSITION, positionId: null },
        positionNameOf,
      ),
    ).toBe("Aufstellung");
  });

  test("a leftover INHERIT reads as managers only, like in the resolver", () => {
    expect(
      getEventWikiReadAudienceLabel(
        { scope: WikiPageEventScope.INHERIT, positionId: null },
        positionNameOf,
      ),
    ).toBe("Event-Manager");
  });
});
