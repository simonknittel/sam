import { VariantStatus } from "@sam-monorepo/database/client";
import {
  assignRole,
  createCitizen,
  createEvent,
  createParticipant,
  createRole,
  createVariant,
  EventSource,
  LINEUP_PERMISSIONS,
  ONE_DAY_MS,
} from "../fixtures/factories";
import {
  clickUntilVisible,
  hoverUntilVisible,
  openPositionCitizenModal,
  pickFilterOption,
  positionCitizenChoice,
  SAVED_TEXT,
} from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";

test("the fleet tab counts the flight-ready ships of app sign-ups and of unmatched Discord RSVPs", async ({
  page,
  prisma,
  signIn,
}) => {
  const organizer = await createCitizen(prisma, { handle: "organisator" });
  /**
   * The two ways a participation row identifies its citizen: an app sign-up
   * carries the citizen id, a Discord RSVP that the Discord sync has not
   * matched to a citizen only the Discord id. The fleet has to find the owner
   * through either one.
   */
  const appSignUp = await createCitizen(prisma, { handle: "app-anmeldung" });
  const discordRsvp = await createCitizen(prisma, { handle: "discord-zusage" });
  const viewer = await createCitizen(prisma, {
    handle: "flotten-gast",
    permissionStrings: ["event;read", "orgFleet;read"],
  });

  const polaris = await createVariant(prisma, {
    manufacturerName: "Roberts Space Industries",
    seriesName: "Polaris",
    variantName: "Polaris",
    status: VariantStatus.FLIGHT_READY,
  });
  const carrack = await createVariant(prisma, {
    manufacturerName: "Anvil Aerospace",
    seriesName: "Carrack",
    variantName: "Carrack",
    status: VariantStatus.NOT_FLIGHT_READY,
  });
  await prisma.ship.createMany({
    data: [
      { ownerId: appSignUp.entity.id, variantId: polaris.variant.id },
      { ownerId: discordRsvp.entity.id, variantId: polaris.variant.id },
      { ownerId: discordRsvp.entity.id, variantId: carrack.variant.id },
    ],
  });

  const event = await createEvent(prisma, {
    name: "Flottenübung",
    discordCreatorId: organizer.entity.discordId!,
    startTime: new Date(Date.now() + ONE_DAY_MS),
    location: "Port Olisar",
  });
  await createParticipant(prisma, {
    eventId: event.id,
    citizen: appSignUp,
    source: EventSource.APP,
  });
  await createParticipant(prisma, {
    eventId: event.id,
    citizen: discordRsvp,
    citizenResolved: false,
  });

  await signIn(viewer.user);
  await page.goto(`/app/events/${event.id}/fleet`);

  const polarisRow = page.getByRole("row").filter({ hasText: "Polaris" });
  await expect(polarisRow).toBeVisible();
  await expect(
    polarisRow.getByRole("cell", { name: "2", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("row").filter({ hasText: "Carrack" }),
  ).toHaveCount(0);
});

test("the sort in the sidebar orders the role summary of the overview", async ({
  page,
  prisma,
  signIn,
}) => {
  const organizer = await createCitizen(prisma, { handle: "organisator" });
  const viewer = await createCitizen(prisma, {
    handle: "uebersicht-gast",
    permissionStrings: ["event;read", "otherRole;read;roleId=*"],
  });
  const medic = await createRole(prisma, { name: "Arzt" });
  const pilot = await createRole(prisma, { name: "Pilot" });
  const gunner = await createRole(prisma, { name: "Schütze" });

  const event = await createEvent(prisma, {
    name: "Rollenübung",
    discordCreatorId: organizer.entity.discordId!,
    startTime: new Date(Date.now() + ONE_DAY_MS),
  });
  /** Arzt once, Pilot twice, Schütze three times */
  for (const [handle, roles] of [
    ["teilnehmer-1", [medic, pilot, gunner]],
    ["teilnehmer-2", [pilot, gunner]],
    ["teilnehmer-3", [gunner]],
  ] as const) {
    const participant = await createCitizen(prisma, { handle });
    for (const role of roles)
      await assignRole(prisma, participant.entity, role);
    await createParticipant(prisma, {
      eventId: event.id,
      citizen: participant,
      source: EventSource.APP,
    });
  }

  await signIn(viewer.user);
  await page.goto(`/app/events/${event.id}`);

  /** Each citizen of the factory also has a role of its own */
  const summaryRows = page
    .getByRole("region", { name: "Rollen/Zertifikate der Teilnehmer" })
    .getByRole("row")
    .filter({ hasText: /^(Arzt|Pilot|Schütze)/ });

  await expect(page.getByRole("combobox", { name: "Sortierung" })).toHaveValue(
    "Name A - Z",
  );
  await expect(summaryRows).toHaveText([
    /Arzt\s*1/,
    /Pilot\s*2/,
    /Schütze\s*3/,
  ]);

  await pickFilterOption(page, "Sortierung", "Anzahl ↓");
  await expect(page).toHaveURL(/sort=count-desc/);
  await expect(summaryRows).toHaveText([
    /Schütze\s*3/,
    /Pilot\s*2/,
    /Arzt\s*1/,
  ]);
});

test("a position application travels from the participant to the manager's assignment, and the manager removes the citizen again", async ({
  page,
  prisma,
  signIn,
  switchUser,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "event-leiter",
    permissionStrings: LINEUP_PERMISSIONS,
  });
  const applicant = await createCitizen(prisma, {
    handle: "bewerber",
    permissionStrings: LINEUP_PERMISSIONS,
  });
  const event = await createEvent(prisma, {
    name: "Operation Eisensturm",
    discordCreatorId: manager.entity.discordId!,
    startTime: new Date(Date.now() + ONE_DAY_MS),
    lineupEnabled: true,
  });
  await createParticipant(prisma, { eventId: event.id, citizen: applicant });
  const position = await prisma.eventPosition.create({
    data: { eventId: event.id, name: "Navigator" },
  });

  await signIn(applicant.user);
  await page.goto(`/app/events/${event.id}/lineup`);

  // The positions list renders client-side only: once the accordion toggle is
  // there, the page is interactive
  await expect(page.getByText("Navigator")).toBeVisible();
  await clickUntilVisible(
    page.getByTitle("Details öffnen"),
    page.getByRole("button", { name: "Interesse anmelden" }),
  );

  await page.getByRole("button", { name: "Interesse anmelden" }).click();
  await expect(
    page.getByText(
      "Erfolgreich gespeichert. Die Anmeldung muss vom Organisator des Events bestätigt werden.",
    ),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Abmelden" })).toBeVisible();
  await expect
    .poll(() =>
      prisma.eventPositionApplication.count({
        where: { positionId: position.id, citizenId: applicant.entity.id },
      }),
    )
    .toBe(1);

  await page.getByRole("button", { name: "Abmelden" }).click();
  await expect(
    page.getByRole("button", { name: "Interesse anmelden" }),
  ).toBeVisible();
  await expect
    .poll(() =>
      prisma.eventPositionApplication.count({
        where: { positionId: position.id },
      }),
    )
    .toBe(0);

  await page.getByRole("button", { name: "Interesse anmelden" }).click();
  await expect
    .poll(() =>
      prisma.eventPositionApplication.count({
        where: { positionId: position.id },
      }),
    )
    .toBe(1);

  await switchUser(manager.user);
  await page.goto(`/app/events/${event.id}/lineup`);

  await expect(page.getByText("Navigator")).toBeVisible();
  /**
   * The list of the participants without a position comes from the server,
   * thus it shows the refresh
   */
  const unassignedNote = page.getByText("Keinem Posten zugeordnet");
  await expect(unassignedNote).toBeVisible();

  const dialog = await openPositionCitizenModal(page, "Navigator");
  const applicantChoice = positionCitizenChoice(
    dialog,
    "Interessenten - Voraussetzungen erfüllt",
    "bewerber",
  );
  await expect(applicantChoice).toHaveCount(1);
  await hoverUntilVisible(
    applicantChoice.getByRole("link", { name: "bewerber", exact: true }),
    page.getByRole("dialog", { name: "Citizen-Details" }),
  );

  await applicantChoice
    .getByRole("button", { name: "bewerber zuweisen", exact: true })
    .click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(unassignedNote).toBeHidden();

  await expect
    .poll(async () => {
      const updatedPosition = await prisma.eventPosition.findUnique({
        where: { id: position.id },
      });
      return updatedPosition?.citizenId;
    })
    .toBe(applicant.entity.id);

  const assignedDialog = await openPositionCitizenModal(page, "Navigator");
  await expect(assignedDialog).toContainText("Zugewiesen: bewerber");
  await assignedDialog.getByRole("button", { name: "Entfernen" }).click();
  await expect(assignedDialog).toBeHidden();
  await expect(unassignedNote).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Citizen für Navigator:" }),
  ).toHaveText("-");
  await expect
    .poll(async () => {
      const updatedPosition = await prisma.eventPosition.findUnique({
        where: { id: position.id },
      });
      return updatedPosition?.citizenId;
    })
    .toBeNull();
});

test("a position application that a different tab changed shows the current state", async ({
  page,
  prisma,
  signIn,
}) => {
  const manager = await createCitizen(prisma, {
    handle: "event-leiter",
    permissionStrings: LINEUP_PERMISSIONS,
  });
  const applicant = await createCitizen(prisma, {
    handle: "bewerber",
    permissionStrings: LINEUP_PERMISSIONS,
  });
  const event = await createEvent(prisma, {
    name: "Operation Zwei Tabs",
    discordCreatorId: manager.entity.discordId!,
    startTime: new Date(Date.now() + ONE_DAY_MS),
    lineupEnabled: true,
  });
  await createParticipant(prisma, { eventId: event.id, citizen: applicant });
  const position = await prisma.eventPosition.create({
    data: { eventId: event.id, name: "Navigator" },
  });
  /**
   * Stops the refresh of the first visit (see the README), thus the refresh of
   * the action is the only one.
   */
  await prisma.readMarker.create({
    data: { citizenId: applicant.entity.id, eventId: event.id },
  });

  await signIn(applicant.user);
  await page.goto(`/app/events/${event.id}/lineup`);

  const applyButton = page.getByRole("button", { name: "Interesse anmelden" });
  const withdrawButton = page.getByRole("button", { name: "Abmelden" });
  await expect(page.getByText("Navigator")).toBeVisible();
  await clickUntilVisible(page.getByTitle("Details öffnen"), applyButton);

  await prisma.eventPositionApplication.create({
    data: { positionId: position.id, citizenId: applicant.entity.id },
  });

  await applyButton.click();
  await expect(withdrawButton).toBeVisible();

  await prisma.eventPositionApplication.deleteMany({
    where: { positionId: position.id },
  });

  await withdrawButton.click();
  await expect(
    page.getByText("Du hast für diesen Posten kein Interesse angemeldet."),
  ).toBeVisible();
  await expect(applyButton).toBeVisible();

  const auditCount = await prisma.auditEvent.count({
    where: {
      type: {
        in: [
          "EVENT_POSITION_APPLICATION_CREATED",
          "EVENT_POSITION_APPLICATION_DELETED",
        ],
      },
    },
  });
  expect(auditCount).toBe(0);
});
