import {
  buildDiscordEventDescription,
  DISCORD_EVENT_DESCRIPTION_MAX_LENGTH,
} from "@sam-monorepo/domain";
import { describe, expect, test, vi } from "vitest";
import { getEventDescriptionLimit } from "./discordEventDescription";

const { BASE_URL } = vi.hoisted(() => ({
  BASE_URL: "https://sam.example.com",
}));

vi.mock("@/modules/common/utils/getBrowserSettings", () => ({
  getBrowserSettings: () => ({ appBaseUrl: BASE_URL }),
}));

describe("getEventDescriptionLimit", () => {
  test("leaves room for the note inside Discord's cap", () => {
    const description = "a".repeat(getEventDescriptionLimit());

    expect(
      buildDiscordEventDescription(
        description,
        `${BASE_URL}/app/events/clhaw95yi0000jr08ybuvy137`,
      ).length,
    ).toBeLessThanOrEqual(DISCORD_EVENT_DESCRIPTION_MAX_LENGTH);
  });
});
