import type { Page } from "@playwright/test";
import {
  CapabilityId,
  GrantOperation,
  LogAnalyzerEntryType,
} from "@sam-monorepo/domain";
import {
  createCitizen,
  createLogAnalyzerEntry,
  createShareGrant,
  createWalletBalanceRows,
} from "../fixtures/factories";
import { toggleLabel } from "../fixtures/interactions";
import { daysAgo, joinPuLine } from "../fixtures/log-analyzer";
import { REMOTE_CONTROL_PROGRAM_PERMISSION } from "../fixtures/remote-control-program";
import { expect, test } from "../fixtures/test";

/**
 * The consumer app of the state `wallet_balance` (see "aUEC Wallet" of
 * docs/architecture/remote-control-program/README.md). The rows come from the database:
 * the relay service writes them for an upload of the desktop companion,
 * which the tests do not run.
 */

const AUEC_WALLET_PAGE_PATH = "/app/auec-wallet";

const fundsAwardedLine = (at: Date, amount: number) =>
  `<${at.toISOString()}> [Notice] <SHUDEvent_OnNotification> Added notification "Awarded ${amount} aUEC: " [81] to queue. New queue size: 1, MissionId: [00000000-0000-0000-0000-000000000000], ObjectiveId: [] [Team_CoreGameplayFeatures][Missions][Comms]`;

const balanceRegion = (page: Page) =>
  page.getByRole("region", { name: "Kontostand", exact: true });

const walletTile = (page: Page, label: string) =>
  page
    .getByRole("region", { name: "Summen" })
    .getByText(label, { exact: true })
    .locator("..");

const logRegion = (page: Page) =>
  page.getByRole("region", { name: "Game Logs" });

const patchesCheckbox = (page: Page) =>
  page.getByRole("checkbox", { name: "Patches anzeigen" });

const citizenSelect = (page: Page) =>
  page.getByRole("combobox", { name: "Citizen", exact: true });

test.describe("the aUEC Wallet", () => {
  test("the owner sees the graph with the patches, the sums with the comparison and the aUEC entries of the own wallet", async ({
    page,
    prisma,
    signIn,
  }) => {
    const owner = await createCitizen(prisma, {
      handle: "wallet-owner",
      permissionStrings: [REMOTE_CONTROL_PROGRAM_PERMISSION],
    });
    const stranger = await createCitizen(prisma, {
      handle: "wallet-stranger",
      permissionStrings: [REMOTE_CONTROL_PROGRAM_PERMISSION],
    });
    await createWalletBalanceRows(prisma, owner.entity.id, [
      // The comparison range: the 30 days before
      { observedAt: daysAgo(40), balance: 50_000, gameEnvironment: "LIVE" },
      { observedAt: daysAgo(35), balance: 80_000, gameEnvironment: "LIVE" },
      // The range of the default preset "30 Tage"
      { observedAt: daysAgo(10), balance: 100_000, gameEnvironment: "LIVE" },
      { observedAt: daysAgo(5), balance: 250_000, gameEnvironment: "LIVE" },
      { observedAt: daysAgo(2), balance: 175_000, gameEnvironment: "LIVE" },
      { observedAt: daysAgo(3), balance: 5_000_000, gameEnvironment: "PTU" },
    ]);
    await createWalletBalanceRows(prisma, stranger.entity.id, [
      { observedAt: daysAgo(4), balance: 999_999, gameEnvironment: "LIVE" },
    ]);
    await prisma.gamePatch.create({
      data: {
        version: "4.12",
        name: "Test Patch",
        releasedAt: daysAgo(7),
        isWipe: true,
      },
    });
    for (const entry of [
      {
        type: LogAnalyzerEntryType.FundsAwardedNotification,
        rawLine: fundsAwardedLine(daysAgo(5), 150_000),
        eventAt: daysAgo(5),
        gameEnvironment: "LIVE",
      },
      // Not an aUEC type
      {
        type: LogAnalyzerEntryType.JoinPu,
        rawLine: joinPuLine(daysAgo(5)),
        eventAt: daysAgo(5),
        gameEnvironment: "LIVE",
      },
      // A different game environment
      {
        type: LogAnalyzerEntryType.FundsAwardedNotification,
        rawLine: fundsAwardedLine(daysAgo(3), 777),
        eventAt: daysAgo(3),
        gameEnvironment: "PTU",
      },
    ])
      await createLogAnalyzerEntry(prisma, {
        ...entry,
        createdById: owner.entity.id,
      });
    await signIn(owner.user);

    await page.goto(AUEC_WALLET_PAGE_PATH);

    await expect(balanceRegion(page).locator(".recharts-line")).toBeVisible();
    await expect(balanceRegion(page).getByText("4.12 (Wipe)")).toBeVisible();
    await expect(walletTile(page, "Einnahmen")).toContainText("150.000");
    // (150,000 − 30,000) / 30,000 against the 30 days before
    await expect(walletTile(page, "Einnahmen")).toContainText(/\+400\s%/);
    await expect(walletTile(page, "Ausgaben")).toContainText("75.000");
    await expect(walletTile(page, "Gewinn")).toContainText("75.000");
    await expect(walletTile(page, "Kontostand")).toContainText("175.000");
    await expect(logRegion(page).locator("tbody tr")).toHaveCount(1);
    await expect(logRegion(page).locator("tbody tr")).toContainText(
      "150.000 aUEC",
    );
    await expect(citizenSelect(page).locator("option")).toHaveText([
      "wallet-owner (du)",
    ]);
    // A copy of the URL shows the same wallet to a different viewer
    await expect(page).toHaveURL(new RegExp(`citizen=${owner.entity.id}`));

    // The value at the end of the graph, after the release of the patch
    const surface = balanceRegion(page).locator(".recharts-surface");
    const surfaceBox = await surface.boundingBox();
    if (!surfaceBox) throw new Error("The graph has no size");
    await surface.hover({
      position: { x: surfaceBox.width - 12, y: surfaceBox.height / 2 },
    });
    await expect(
      balanceRegion(page).getByText("Patch 4.12 – Test Patch"),
    ).toBeVisible();

    await toggleLabel(page, patchesCheckbox(page)).click();

    await expect(page).toHaveURL(/patches=off/);
    await expect(balanceRegion(page).getByText("4.12 (Wipe)")).toHaveCount(0);

    await toggleLabel(page, patchesCheckbox(page)).click();

    await expect(page).not.toHaveURL(/patches=/);
    await expect(balanceRegion(page).getByText("4.12 (Wipe)")).toBeVisible();

    await page
      .getByRole("radiogroup", { name: "Environment" })
      .getByText("PTU", { exact: true })
      .click();

    await expect(page).toHaveURL(/environment=PTU/);
    await expect(walletTile(page, "Kontostand")).toContainText("5.000.000");
    await expect(balanceRegion(page).getByText("4.12 (Wipe)")).toHaveCount(0);
    await expect(logRegion(page).locator("tbody tr")).toContainText("777 aUEC");
  });

  test("a viewer with a history grant selects the owner, and a viewer without a grant does not see the owner", async ({
    page,
    prisma,
    signIn,
    switchUser,
  }) => {
    const owner = await createCitizen(prisma, {
      handle: "wallet-owner",
      permissionStrings: [REMOTE_CONTROL_PROGRAM_PERMISSION],
    });
    const historyViewer = await createCitizen(prisma, {
      handle: "wallet-history-viewer",
      permissionStrings: [REMOTE_CONTROL_PROGRAM_PERMISSION],
    });
    const outsider = await createCitizen(prisma, {
      handle: "wallet-outsider",
      permissionStrings: [REMOTE_CONTROL_PROGRAM_PERMISSION],
    });
    await createWalletBalanceRows(prisma, owner.entity.id, [
      { observedAt: daysAgo(6), balance: 400_000, gameEnvironment: "LIVE" },
      { observedAt: daysAgo(3), balance: 300_000, gameEnvironment: "LIVE" },
    ]);
    await createShareGrant(prisma, {
      ownerId: owner.entity.id,
      granteeCitizenId: historyViewer.entity.id,
      startsAt: new Date(),
      capabilityIds: [CapabilityId.WalletBalance],
      operation: GrantOperation.ReadHistory,
    });
    await signIn(historyViewer.user);

    await page.goto(AUEC_WALLET_PAGE_PATH);
    await expect(
      page.getByText("Es gibt noch keinen Kontostand.", { exact: false }),
    ).toBeVisible();
    // The log list shows also without wallet data
    await expect(
      logRegion(page).getByText("In diesem Zeitraum gibt es keine Einträge."),
    ).toBeVisible();
    await citizenSelect(page).selectOption({
      label: "wallet-owner (ohne die letzten 8 Stunden)",
    });

    await expect(citizenSelect(page).locator("option:checked")).toHaveText(
      "wallet-owner (ohne die letzten 8 Stunden)",
    );
    await expect(page).toHaveURL(new RegExp(`citizen=${owner.entity.id}`));
    await expect(balanceRegion(page).locator(".recharts-line")).toBeVisible();
    await expect(walletTile(page, "Kontostand")).toContainText("300.000");
    await expect(walletTile(page, "Ausgaben")).toContainText("100.000");
    await expect(
      logRegion(page).getByText(
        "Die Game Logs sind nicht für dich freigegeben.",
      ),
    ).toBeVisible();

    await switchUser(outsider.user);
    await page.goto(AUEC_WALLET_PAGE_PATH);

    await expect(citizenSelect(page).locator("option")).toHaveText([
      "wallet-outsider (du)",
    ]);

    await page.goto(`${AUEC_WALLET_PAGE_PATH}?citizen=${owner.entity.id}`);

    await expect(
      page.getByText("Den Kontostand dieses Citizens kannst du nicht sehen."),
    ).toBeVisible();
    await expect(citizenSelect(page).locator("option:checked")).toHaveText(
      "Anderer Citizen",
    );
    await expect(walletTile(page, "Kontostand")).toHaveCount(0);
  });
});
