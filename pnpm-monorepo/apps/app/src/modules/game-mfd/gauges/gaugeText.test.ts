import {
  GameLocomotion,
  GameMasterMode,
  GameOperatorMode,
  GameSessionState,
  GAUGE_FIELDS,
  GaugeFieldId,
  GaugeFieldKind,
} from "@sam-monorepo/domain";
import { expect, test } from "vitest";
import { GAUGE_PRESENTATIONS } from "./gaugePresentations";
import { getGaugeText } from "./gaugeText";

const NOW = new Date("2026-12-27T10:00:00.000Z");

const listFieldIds = (kind: GaugeFieldKind) =>
  Object.values(GaugeFieldId).filter((id) => GAUGE_FIELDS[id].kind === kind);

test("each code has its words, and each moment has its format", () => {
  expect(
    listFieldIds(GaugeFieldKind.Code).filter(
      (id) => !GAUGE_PRESENTATIONS[id].codeTexts,
    ),
  ).toEqual([]);
  expect(
    listFieldIds(GaugeFieldKind.Time).filter(
      (id) => !GAUGE_PRESENTATIONS[id].formatTime,
    ),
  ).toEqual([]);
});

test.each([
  [GaugeFieldId.Locomotion, GameLocomotion.OnFoot, "ON FOOT"],
  [GaugeFieldId.Locomotion, GameLocomotion.Unspecified, null],
  [GaugeFieldId.OperatorMode, GameOperatorMode.Salvage, "SALVAGE"],
  // The reserved value of the game
  [GaugeFieldId.OperatorMode, 10, null],
  [GaugeFieldId.MasterMode, GameMasterMode.Unspecified, "SMP"],
  [GaugeFieldId.MasterMode, GameMasterMode.Navigation, "NAV"],
  [GaugeFieldId.SessionState, GameSessionState.FrontEnd, "MAIN MENU"],
  [GaugeFieldId.SessionState, GameSessionState.InGame, "IN GAME"],
])("the code of %s: %s", (fieldId, code, text) => {
  expect(getGaugeText(fieldId, code, NOW)).toBe(text);
});

test("a moment shows the time left, the time since it, or the date of the game", () => {
  const now = NOW.getTime();

  expect(getGaugeText(GaugeFieldId.ContractEnd, now + 90_000, NOW)).toBe(
    "1:30",
  );
  expect(getGaugeText(GaugeFieldId.LastLifeEventTime, now - 134_000, NOW)).toBe(
    "2:14",
  );
  expect(
    getGaugeText(
      GaugeFieldId.UniverseTime,
      Date.UTC(2954, 0, 12, 8, 53, 20),
      NOW,
    ),
  ).toBe("12\u00A0JAN\u00A02954 08:53");
  // The schema accepts it, but it is after the last date of JavaScript
  expect(
    getGaugeText(GaugeFieldId.UniverseTime, Number.MAX_SAFE_INTEGER, NOW),
  ).toBeNull();
});
