import {
  createCurrentStates,
  getGrpcFrameStates,
} from "../fixtures/current-states";
import { createCitizen } from "../fixtures/factories";
import { hoverUntilVisible } from "../fixtures/interactions";
import { REMOTE_CONTROL_PROGRAM_PERMISSION } from "../fixtures/remote-control-program";
import { expect, test } from "../fixtures/test";

test("the name of a field opens its official description", async ({
  page,
  prisma,
  signIn,
}) => {
  const pilot = await createCitizen(prisma, {
    handle: "inspector-pilot",
    permissionStrings: [REMOTE_CONTROL_PROGRAM_PERMISSION],
  });
  await createCurrentStates(
    prisma,
    pilot,
    getGrpcFrameStates("Seated as the pilot of a powered RSI Apollo"),
  );
  await signIn(pilot.user);
  await page.goto("/app/game-telemetry-inspector");

  const description = page.getByRole("dialog", {
    name: "Beschreibung von vehicle.speed",
    exact: true,
  });
  await hoverUntilVisible(
    // The browser puts a space before the hidden part of the name
    page.getByRole("button", {
      name: /^vehicle\.speed ?, Beschreibung anzeigen$/,
    }),
    description,
  );
  await expect(
    description.getByText("Current speed in meters per second"),
  ).toHaveAttribute("lang", "en");
});
