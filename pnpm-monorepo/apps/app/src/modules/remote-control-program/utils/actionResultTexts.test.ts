import { ActionResult, ActionResultReason } from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import {
  ACTION_RESULT_REASON_TEXTS,
  formatActionResult,
} from "./actionResultTexts";

describe("formatActionResult", () => {
  test("gives the result without a reason", () => {
    expect(formatActionResult(ActionResult.Applied, null)).toBe("Ausgeführt");
  });

  test("gives the result with the text of a known reason", () => {
    expect(
      formatActionResult(ActionResult.Refused, ActionResultReason.ActionsOff),
    ).toBe("Abgelehnt: Aktionen im Desktop Companion aus");
    expect(
      formatActionResult(
        ActionResult.Unavailable,
        ActionResultReason.NoRuntime,
      ),
    ).toBe(
      "Nicht erreichbar: Kein Desktop Companion online, der Aktionen erlaubt",
    );
  });

  test("gives an unknown reason of a runtime as it is", () => {
    expect(formatActionResult(ActionResult.Failed, "status_9")).toBe(
      "Fehlgeschlagen: Unbekannter Grund (status_9)",
    );
    // Not a key of the prototype of an object
    expect(formatActionResult(ActionResult.Failed, "constructor")).toBe(
      "Fehlgeschlagen: Unbekannter Grund (constructor)",
    );
  });

  test("has a text for each known reason", () => {
    for (const reason of Object.values(ActionResultReason))
      expect(ACTION_RESULT_REASON_TEXTS[reason], reason).toBeTruthy();
  });
});
