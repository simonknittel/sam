import { describe, expect, test } from "vitest";
import { getWatchedCitizenIds } from "./lineupLiveStatusCitizens";

const citizen = (id: string, deletedAt: Date | null = null) => ({
  id,
  handle: id,
  deletedAt,
});

describe("getWatchedCitizenIds", () => {
  test("watches the citizens of the positions with the option on, in the order of the lineup", () => {
    expect(
      getWatchedCitizenIds([
        {
          showLiveStatus: true,
          citizen: citizen("lead"),
          childPositions: [
            { showLiveStatus: true, citizen: citizen("pilot") },
            { showLiveStatus: true, citizen: null },
          ],
        },
        { showLiveStatus: true, citizen: citizen("gunner") },
      ]),
    ).toEqual(["lead", "pilot", "gunner"]);
  });

  test("does not watch the citizen of a position with the option off, but its children", () => {
    expect(
      getWatchedCitizenIds([
        {
          showLiveStatus: false,
          citizen: citizen("lead"),
          childPositions: [{ showLiveStatus: true, citizen: citizen("pilot") }],
        },
      ]),
    ).toEqual(["pilot"]);
  });

  test("keeps a citizen watched when a different position shows the citizen", () => {
    expect(
      getWatchedCitizenIds([
        { showLiveStatus: false, citizen: citizen("pilot") },
        { showLiveStatus: true, citizen: citizen("pilot") },
      ]),
    ).toEqual(["pilot"]);
  });

  test("does not watch a deleted citizen", () => {
    expect(
      getWatchedCitizenIds([
        { showLiveStatus: true, citizen: citizen("gone", new Date()) },
      ]),
    ).toEqual([]);
  });
});
