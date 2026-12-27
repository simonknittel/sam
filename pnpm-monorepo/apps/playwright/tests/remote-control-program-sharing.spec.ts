import type { Locator, Page } from "@playwright/test";
import { CapabilityId, GranteeKind } from "@sam-monorepo/domain";
import { createCitizen, createShareGrant } from "../fixtures/factories";
import {
  clickUntilVisible,
  FORBIDDEN_TEXT,
  pickFromSearch,
} from "../fixtures/interactions";
import {
  appendLogLines,
  applyDateRange,
  blueprintLine,
  createBackupFile,
  daysAgo,
  joinPuLine,
  LOG_ANALYZER_PAGE_PATH,
  LOG_ANALYZER_PERMISSIONS,
  minutesAgo,
  rowOf,
  stubDirectoryPicker,
  tableRows,
} from "../fixtures/log-analyzer";
import {
  closeSharingPopover,
  countOlderEntries,
  createShareGrantInPopover,
  expectUploadedLines,
  LIVE_UPLOAD_TIMEOUT,
  openOlderEntriesUpload,
  openSharingPopover,
  relayConnectionState,
  revokeShareGrantInPopover,
  shareGrantItem,
  ShareGrantKind,
  SharingPopoverSection,
  showSharingPopoverSection,
  startBrowserRuntime,
  turnOnLogEntryTypes,
  uploadedLines,
} from "../fixtures/remote-control-program";
import { expect, test } from "../fixtures/test";

/**
 * The end-to-end paths of the Remote Control Program with the Log Analyzer
 * as the control UI: the rule for the upload, the grants, the realtime
 * delivery and the request for older entries (see
 * docs/architecture/remote-control-program/README.md). The browser runtime reads the
 * folder of `stubDirectoryPicker()` every 10 seconds, thus each new line
 * takes some seconds.
 */

/** Some reads of the folder and two browsers per test */
const SHARING_TEST_TIMEOUT = 180_000;

/** The owner also picks the citizen of a grant, which needs `citizen;read` */
const OWNER_PERMISSIONS = [...LOG_ANALYZER_PERMISSIONS, "citizen;read"];

const BLUEPRINT_TYPE_TITLE = "Blueprint erhalten";
const CONTRACT_TYPE_TITLE = "Contract angenommen";

const MISSION_ID = "bf7d2465-cf1e-480b-ae5c-25040d716e5f";

/** The name of the contract is the message of the entry */
const contractAcceptedLine = (at: Date, contract: string) =>
  `<${at.toISOString()}> [Notice] <SHUDEvent_OnNotification> Added notification "Contract Accepted:  ${contract}: " [4] to queue. New queue size: 1, MissionId: [${MISSION_ID}], ObjectiveId: [] [Team_CoreGameplayFeatures][Missions][Comms]`;

/**
 * The owner opens the Log Analyzer, selects the folder in the sharing
 * popover and turns on the types. The popover stays open.
 */
const startSharing = async (
  page: Page,
  folderLines: readonly string[],
  typeTitles: readonly string[],
) => {
  await stubDirectoryPicker(page, folderLines);
  await page.goto(LOG_ANALYZER_PAGE_PATH);
  await startBrowserRuntime(page);
  await expect(relayConnectionState(page, "Verbunden")).toBeVisible();
  await turnOnLogEntryTypes(page, typeTitles);
};

/** The first read of the feed ended, thus an empty table stays empty */
const waitForFeed = async (page: Page) => {
  await expect(
    page.getByRole("button", { name: "Filter", exact: true }),
  ).toBeVisible();
  await expect(page.getByText("Lade Einträge …")).toHaveCount(0);
};

/**
 * Collects the text of each WebSocket frame that the page gets from now on,
 * also after a reload. The relay service sends the new entries through the
 * realtime service.
 */
const recordReceivedFrames = (page: Page) => {
  const frames: string[] = [];
  page.on("websocket", (webSocket) => {
    webSocket.on("framereceived", ({ payload }) => {
      frames.push(payload.toString());
    });
  });

  return {
    /** Waits until a frame contains the text */
    expectFrameWith: (text: string) =>
      expect
        .poll(() => frames.some((frame) => frame.includes(text)))
        .toBe(true),
    framesWith: (text: string) =>
      frames.filter((frame) => frame.includes(text)),
  };
};

test("only the lines that the runtime reads live leave the machine, and only of the types that are on", async ({
  page,
  prisma,
  signIn,
}) => {
  test.setTimeout(SHARING_TEST_TIMEOUT);

  const owner = await createCitizen(prisma, {
    handle: "rcp-teiler",
    permissionStrings: LOG_ANALYZER_PERMISSIONS,
  });
  await signIn(owner.user);

  await startSharing(
    page,
    [
      blueprintLine(minutesAgo(5), "Alter Helm"),
      contractAcceptedLine(minutesAgo(4), "Alter Auftrag"),
    ],
    [BLUEPRINT_TYPE_TITLE, CONTRACT_TYPE_TITLE],
  );
  await closeSharingPopover(page);

  /** The lines from before the start stay on the machine */
  await expect(rowOf(page, "Alter Helm")).toBeVisible();
  await expect(rowOf(page, "Alter Auftrag")).toBeVisible();

  const blueprintAfterStart = blueprintLine(new Date(), "Neuer Helm");
  const contractAfterStart = contractAcceptedLine(new Date(), "Neuer Auftrag");
  await appendLogLines(page, [
    blueprintAfterStart,
    /** A type that is off */
    joinPuLine(new Date()),
    contractAfterStart,
  ]);

  await expectUploadedLines(prisma, owner, [
    blueprintAfterStart,
    contractAfterStart,
  ]);
  await expect(rowOf(page, "Shard-Beitritt")).toBeVisible();

  /** The table tells which entries SAM has */
  for (const uploadedText of ["Neuer Helm", "Neuer Auftrag"])
    await expect(
      rowOf(page, uploadedText).getByRole("img", {
        name: "Hochgeladen",
        exact: true,
      }),
    ).toBeVisible();
  for (const localText of ["Alter Helm", "Alter Auftrag", "Shard-Beitritt"])
    await expect(
      rowOf(page, localText).getByRole("img", {
        name: "Nur auf diesem Computer",
      }),
    ).toBeVisible();

  /** The relay keeps the context of each entry (principle 13) */
  expect(
    await prisma.logAnalyzerEntry.count({
      where: { createdById: owner.entity.id, runtimeId: null },
    }),
  ).toBe(0);
});

test("a grant shows the new entries of the owner in realtime, and a revocation stops them", async ({
  page,
  prisma,
  signIn,
  openSignedInBrowser,
}) => {
  test.setTimeout(SHARING_TEST_TIMEOUT);

  const owner = await createCitizen(prisma, {
    handle: "rcp-eigentuemer",
    permissionStrings: OWNER_PERMISSIONS,
  });
  const grantee = await createCitizen(prisma, {
    handle: "rcp-empfaenger",
    permissionStrings: LOG_ANALYZER_PERMISSIONS,
  });
  await signIn(owner.user);
  await startSharing(page, [], [BLUEPRINT_TYPE_TITLE]);

  const lineBeforeGrant = blueprintLine(new Date(), "Vor der Freigabe");
  await appendLogLines(page, [lineBeforeGrant]);
  await expectUploadedLines(prisma, owner, [lineBeforeGrant]);

  /** Without a grant, the grantee sees nothing of the owner */
  const granteePage = await openSignedInBrowser(grantee.user);
  const granteeFrames = recordReceivedFrames(granteePage);
  await granteePage.goto(LOG_ANALYZER_PAGE_PATH);
  await waitForFeed(granteePage);
  await expect(tableRows(granteePage)).toHaveCount(0);

  await createShareGrantInPopover(page, "rcp-empfaenger");

  /** The page of the grantee gets the new entry without a reload */
  const lineWithGrant = blueprintLine(new Date(), "Mit Freigabe");
  await appendLogLines(page, [lineWithGrant]);
  await expect(rowOf(granteePage, "Mit Freigabe")).toBeVisible({
    timeout: LIVE_UPLOAD_TIMEOUT,
  });
  await expect(
    rowOf(granteePage, "Mit Freigabe").getByRole("link", {
      name: "rcp-eigentuemer",
    }),
  ).toBeVisible();

  /** The grant shows only the entries from its start (decision 8) */
  await granteePage.reload();
  await waitForFeed(granteePage);
  await expect(rowOf(granteePage, "Mit Freigabe")).toBeVisible();
  await expect(rowOf(granteePage, "Vor der Freigabe")).toHaveCount(0);

  await revokeShareGrantInPopover(page, "rcp-empfaenger");

  const lineAfterRevocation = blueprintLine(new Date(), "Nach dem Widerruf");
  await appendLogLines(page, [lineAfterRevocation]);
  await expectUploadedLines(prisma, owner, [
    lineBeforeGrant,
    lineWithGrant,
    lineAfterRevocation,
  ]);

  /**
   * The entry of a new grant goes up at least one read of the folder later,
   * through the same queue of the grantee in the relay service. Thus an
   * entry after the revocation comes before it.
   */
  await createShareGrant(prisma, {
    ownerId: owner.entity.id,
    granteeCitizenId: grantee.entity.id,
    startsAt: new Date(),
  });
  await appendLogLines(page, [blueprintLine(new Date(), "Zweite Freigabe")]);
  await expect(rowOf(granteePage, "Zweite Freigabe")).toBeVisible({
    timeout: LIVE_UPLOAD_TIMEOUT,
  });
  await granteeFrames.expectFrameWith("Zweite Freigabe");
  expect(granteeFrames.framesWith("Nach dem Widerruf")).toEqual([]);

  await granteePage.reload();
  await waitForFeed(granteePage);
  await expect(rowOf(granteePage, "Zweite Freigabe")).toBeVisible();
  /** The header row and the entry of the new grant */
  await expect(tableRows(granteePage)).toHaveCount(2);
});

test("the owner changes the grantee and the data of a grant, and the grant keeps its validity", async ({
  page,
  prisma,
  signIn,
}) => {
  const owner = await createCitizen(prisma, {
    handle: "rcp-eigentuemer",
    permissionStrings: OWNER_PERMISSIONS,
  });
  const [previousGrantee, newGrantee] = [
    await createCitizen(prisma, { handle: "rcp-bisher" }),
    await createCitizen(prisma, { handle: "rcp-neu" }),
  ];
  // Before the live window
  const startsAt = daysAgo(3);
  const { id } = await createShareGrant(prisma, {
    ownerId: owner.entity.id,
    granteeCitizenId: previousGrantee.entity.id,
    startsAt,
    capabilityIds: [CapabilityId.LogEntries, CapabilityId.PlayerStatus],
  });
  await signIn(owner.user);
  await page.goto(LOG_ANALYZER_PAGE_PATH);
  await openSharingPopover(page);
  const section = await showSharingPopoverSection(
    page,
    SharingPopoverSection.Grants,
  );
  const form = section.getByRole("form", { name: "Live-Freigabe bearbeiten" });

  await clickUntilVisible(
    shareGrantItem(page, "rcp-bisher").getByRole("button", {
      name: "Bearbeiten",
    }),
    form,
  );
  const gameLogs = form.getByRole("checkbox", { name: "Game Logs" });
  await expect(gameLogs).toBeChecked();
  await expect(
    form.getByRole("checkbox", { name: "Kontostand" }),
  ).not.toBeChecked();
  await expect(form.getByRole("radio", { name: "Unverändert" })).toBeChecked();

  await form.getByText("Game Logs", { exact: true }).click();
  await expect(gameLogs).not.toBeChecked();
  await pickFromSearch(
    page,
    form.getByRole("combobox", { name: "Citizen", exact: true }),
    "rcp-neu",
  );
  await form.getByRole("button", { name: "Speichern" }).click();

  await expect(form).toHaveCount(0);
  await expect(shareGrantItem(page, "rcp-neu")).toBeVisible();
  await expect(shareGrantItem(page, "rcp-bisher")).toHaveCount(0);
  await expect(prisma.shareGrant.findMany()).resolves.toEqual([
    expect.objectContaining({
      id,
      granteeCitizenId: newGrantee.entity.id,
      capabilityIds: [CapabilityId.PlayerStatus],
      startsAt,
      endsAt: null,
      revokedAt: null,
    }),
  ]);
});

test("the owner excludes a citizen from a grant to everyone, and each change of the data keeps the exception", async ({
  page,
  prisma,
  signIn,
}) => {
  const owner = await createCitizen(prisma, {
    handle: "rcp-eigentuemer",
    permissionStrings: OWNER_PERMISSIONS,
  });
  const excludedCitizen = await createCitizen(prisma, {
    handle: "rcp-ausgenommen",
  });
  await signIn(owner.user);
  await page.goto(LOG_ANALYZER_PAGE_PATH);
  await openSharingPopover(page);
  const section = await showSharingPopoverSection(
    page,
    SharingPopoverSection.Grants,
  );
  const newForm = section.getByRole("form", { name: ShareGrantKind.Live });
  await clickUntilVisible(
    section.getByRole("button", { name: ShareGrantKind.Live }),
    newForm,
  );

  const exceptions = (form: Locator) =>
    form.getByRole("combobox", { name: "Ausnahmen (optional)" });
  /** One citizen has no exceptions */
  await expect(exceptions(newForm)).toHaveCount(0);
  await newForm.getByText("Alle", { exact: true }).click();
  await pickFromSearch(page, exceptions(newForm), "rcp-ausgenommen");
  await newForm.getByRole("button", { name: "Freigeben" }).click();
  await expect(newForm).toHaveCount(0);

  const item = section
    .getByRole("listitem")
    .filter({ hasText: "außer rcp-ausgenommen" });
  const editForm = section.getByRole("form", {
    name: "Live-Freigabe bearbeiten",
  });
  await clickUntilVisible(
    item.getByRole("button", { name: "Bearbeiten" }),
    editForm,
  );
  await expect(
    editForm.getByRole("link", { name: "rcp-ausgenommen" }),
  ).toBeVisible();
  await editForm.getByText("Game Logs", { exact: true }).click();
  await editForm.getByRole("button", { name: "Speichern" }).click();
  await expect(editForm).toHaveCount(0);
  await expect(item).toBeVisible();

  const findGrants = () =>
    prisma.shareGrant.findMany({
      select: {
        granteeKind: true,
        capabilityIds: true,
        excludedCitizens: { select: { citizenId: true } },
      },
    });
  const excludedCitizens = [{ citizenId: excludedCitizen.entity.id }];
  await expect(findGrants()).resolves.toEqual([
    {
      granteeKind: GranteeKind.everyone,
      capabilityIds: expect.arrayContaining([CapabilityId.LogEntries]),
      excludedCitizens,
    },
  ]);

  /** A save before the citizen picker loaded must not remove the exception */
  await page.route(/getAllCitizens/, () => undefined);
  await page.reload();
  await openSharingPopover(page);
  await showSharingPopoverSection(page, SharingPopoverSection.Grants);
  await clickUntilVisible(
    item.getByRole("button", { name: "Bearbeiten" }),
    editForm,
  );
  await expect(exceptions(editForm)).toHaveCount(0);
  await editForm.getByText("Game Logs", { exact: true }).click();
  await editForm.getByRole("button", { name: "Speichern" }).click();
  await expect(editForm).toHaveCount(0);
  await expect(findGrants()).resolves.toEqual([
    {
      granteeKind: GranteeKind.everyone,
      capabilityIds: expect.not.arrayContaining([CapabilityId.LogEntries]),
      excludedCitizens,
    },
  ]);
});

test("admin mode replaces the permissions of an admin, but not a grant", async ({
  page,
  prisma,
  signIn,
  enableAdminMode,
  openSignedInBrowser,
}) => {
  test.setTimeout(SHARING_TEST_TIMEOUT);

  const admin = await createCitizen(prisma, {
    handle: "rcp-admin",
    admin: true,
  });
  const owner = await createCitizen(prisma, {
    handle: "rcp-eigentuemer",
    permissionStrings: LOG_ANALYZER_PERMISSIONS,
  });
  await signIn(admin.user);
  const adminFrames = recordReceivedFrames(page);
  await page.goto(LOG_ANALYZER_PAGE_PATH);
  await expect(page.getByText(FORBIDDEN_TEXT)).toBeVisible();

  /** The runtime of the admin connects and uploads, also without a role */
  await enableAdminMode();
  await startSharing(page, [], [BLUEPRINT_TYPE_TITLE]);
  const lineOfAdmin = blueprintLine(new Date(), "Vom Admin");
  await appendLogLines(page, [lineOfAdmin]);
  await expectUploadedLines(prisma, admin, [lineOfAdmin]);
  await closeSharingPopover(page);

  const ownerPage = await openSignedInBrowser(owner.user);
  await startSharing(ownerPage, [], [BLUEPRINT_TYPE_TITLE]);
  const lineWithoutGrant = blueprintLine(new Date(), "Ohne Freigabe");
  await appendLogLines(ownerPage, [lineWithoutGrant]);
  await expectUploadedLines(prisma, owner, [lineWithoutGrant]);
  await expect(rowOf(page, "Vom Admin")).toBeVisible();

  /**
   * The entry of the grant goes up at least one read of the folder later,
   * through the same queue of the admin in the relay service. Thus an entry
   * without a grant comes before it.
   */
  await createShareGrant(prisma, {
    ownerId: owner.entity.id,
    granteeCitizenId: admin.entity.id,
    startsAt: new Date(),
  });
  await appendLogLines(ownerPage, [blueprintLine(new Date(), "Mit Freigabe")]);
  await expect(rowOf(page, "Mit Freigabe")).toBeVisible({
    timeout: LIVE_UPLOAD_TIMEOUT,
  });
  await adminFrames.expectFrameWith("Mit Freigabe");
  expect(adminFrames.framesWith("Ohne Freigabe")).toEqual([]);
  await expect(rowOf(page, "Ohne Freigabe")).toHaveCount(0);
});

test("older entries go up only on a confirmed request, and only a history grant shares them", async ({
  page,
  prisma,
  signIn,
  openSignedInBrowser,
}) => {
  test.setTimeout(SHARING_TEST_TIMEOUT);

  const owner = await createCitizen(prisma, {
    handle: "rcp-archivar",
    permissionStrings: OWNER_PERMISSIONS,
  });
  const viewer = await createCitizen(prisma, {
    handle: "rcp-leser",
    permissionStrings: LOG_ANALYZER_PERMISSIONS,
  });
  await signIn(owner.user);

  const oldEventAt = daysAgo(40);
  const oldLine = blueprintLine(oldEventAt, "Alter Bauplan");
  await stubDirectoryPicker(
    page,
    [blueprintLine(minutesAgo(5), "Aktueller Bauplan")],
    [
      createBackupFile(oldEventAt, oldLine),
      /** A type that is off */
      createBackupFile(daysAgo(39), joinPuLine(daysAgo(39))),
    ],
  );
  await page.goto(LOG_ANALYZER_PAGE_PATH);
  await startBrowserRuntime(page);
  await turnOnLogEntryTypes(page, [BLUEPRINT_TYPE_TITLE]);

  const form = await openOlderEntriesUpload(page);
  const uploadButton = form.getByRole("button", {
    name: "Hochladen",
    exact: true,
  });

  /** A day that gives no limit must not count all entries */
  await form.getByLabel("Bis").fill("0026-06-30");
  await form.getByRole("button", { name: "Einträge zählen" }).click();
  await expect(form.getByText("Ein Datum ist ungültig.")).toBeVisible();
  await expect(uploadButton).toHaveCount(0);

  /** A change of the range needs a new count */
  await countOlderEntries(form, daysAgo(44), daysAgo(43));
  await expect(
    form.getByText(
      "In diesem Zeitraum gibt es keine weiteren Einträge zum Hochladen.",
    ),
  ).toBeVisible();

  /** Only the types that are on */
  await countOlderEntries(form, daysAgo(42), daysAgo(38));
  await expect(form.getByText("Anzahl: 1", { exact: true })).toBeVisible();
  expect(await uploadedLines(prisma, owner)).toEqual([]);

  await uploadButton.click();
  await expect(uploadButton).toHaveCount(0);
  await expectUploadedLines(prisma, owner, [oldLine]);

  /** The entry is older than the live window: only a history grant shares it (decision 30) */
  const viewerPage = await openSignedInBrowser(viewer.user);
  const showOlderEntries = async () => {
    await viewerPage.goto(LOG_ANALYZER_PAGE_PATH);
    await applyDateRange(viewerPage, daysAgo(42), daysAgo(38));
    await waitForFeed(viewerPage);
  };
  await showOlderEntries();
  await expect(rowOf(viewerPage, "Alter Bauplan")).toHaveCount(0);

  await createShareGrantInPopover(page, "rcp-leser", ShareGrantKind.History);
  await showOlderEntries();
  await expect(rowOf(viewerPage, "Alter Bauplan")).toBeVisible();
  await expect(tableRows(viewerPage)).toHaveCount(2);

  await revokeShareGrantInPopover(page, "rcp-leser");
  await showOlderEntries();
  await expect(rowOf(viewerPage, "Alter Bauplan")).toHaveCount(0);
});
