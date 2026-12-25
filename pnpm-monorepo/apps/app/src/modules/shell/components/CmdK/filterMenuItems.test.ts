import { expect, test } from "vitest";
import { filterMenuItems } from "./filterMenuItems";

const ITEMS = [
  { label: "Karriere" },
  { label: "Flotte", keywords: ["Schiffe"] },
  { label: "Meine Schiffe" },
  { label: "Strafpunkte" },
];

test.each([
  { text: "meine schiffe", labels: ["Meine Schiffe"] },
  { text: "SCHIFF", labels: ["Flotte", "Meine Schiffe"] },
  { text: "punkte", labels: ["Strafpunkte"] },
  // The letters are in "Karriere", but not the word
  { text: "kai", labels: [] },
])("$text finds $labels", ({ text, labels }) => {
  expect(
    filterMenuItems(ITEMS, text)
      .map(({ label }) => label)
      .toSorted(),
  ).toEqual(labels);
});
