import { LiveStatusSeverity } from "@/modules/events/utils/lineupLiveStatus";
import {
  CapabilityId,
  GameLocomotion,
  type PlayerVitals,
} from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import { getValueSeverities } from "./valueSeverities";

/** A player on foot who is thirsty (made-up values) */
const THIRSTY_VITALS: PlayerVitals = {
  health: { current: 100, maximum: 100 },
  oxygen: { current: 1, maximum: 1 },
  hunger: { current: 100, maximum: 100 },
  thirst: { current: 20, maximum: 100 },
  body_temperature: 36.5,
  heart_rate: 72,
  gravity: 1,
  pressure: 1,
  locomotion: GameLocomotion.OnFoot,
  crew_role: 0,
  seat_name: null,
  outside_temperature: 21,
  has_breathable_air: true,
  player_name: "TestPilot",
  operator_mode: null,
};

describe("getValueSeverities", () => {
  test("gives the severities of the lineup status by the paths of the vitals", () => {
    const severities = getValueSeverities({
      capability_id: CapabilityId.PlayerStatus,
      capability_version: 2,
      value: {
        vitals: THIRSTY_VITALS,
        vehicle: null,
        weapons: null,
        tracked_contract: null,
      },
    });

    expect(Object.fromEntries(severities)).toEqual({
      "vitals.health.current": LiveStatusSeverity.None,
      "vitals.oxygen.current": LiveStatusSeverity.None,
      "vitals.hunger.current": LiveStatusSeverity.None,
      "vitals.thirst.current": LiveStatusSeverity.Medium,
      "vitals.body_temperature": LiveStatusSeverity.None,
      "vitals.heart_rate": LiveStatusSeverity.None,
      "vitals.has_breathable_air": LiveStatusSeverity.None,
    });
  });

  test("gives no severity for a state without limits", () => {
    expect(
      getValueSeverities({
        capability_id: CapabilityId.WalletBalance,
        capability_version: 1,
        value: { balance: 0 },
      }).size,
    ).toBe(0);
  });
});
