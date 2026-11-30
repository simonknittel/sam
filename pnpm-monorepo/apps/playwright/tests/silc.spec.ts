import type { Page } from "@playwright/test";
import { expectAuditEvents } from "../fixtures/audit";
import { createCitizen, createSilcTransaction } from "../fixtures/factories";
import {
  clickUntilUrl,
  clickUntilVisible,
  DELETED_TEXT,
  fillUntilValue,
  modal,
  pickFilterOption,
  pickFromSearch,
  SAVED_TEXT,
  sectionByHeading,
} from "../fixtures/interactions";
import { expect, test } from "../fixtures/test";

const SILC_ADMIN_PERMISSIONS = [
  "silcBalanceOfOtherCitizen;read",
  "silcTransactionOfOtherCitizen;manage",
  "citizen;read",
];

const balancesTile = (page: Page) => sectionByHeading(page, "Übersicht");

const balanceTableHandles = (page: Page) =>
  balancesTile(page).getByRole("table").getByRole("link");

test("a transaction created through the UI updates the balances table, its order and the system log", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "silc-verwalter",
    permissionStrings: [...SILC_ADMIN_PERMISSIONS, "systemLog;read"],
  });
  const leader = await createCitizen(prisma, { handle: "silc-spitze" });
  const receiver = await createCitizen(prisma, { handle: "silc-empfaenger" });
  await createSilcTransaction(prisma, {
    receiverId: leader.entity.id,
    value: 30,
  });
  await createSilcTransaction(prisma, {
    receiverId: receiver.entity.id,
    value: 10,
  });

  await signIn(admin.user);
  await page.goto("/app/silc/dashboard");
  const handles = balanceTableHandles(page);
  await expect(handles).toHaveText(["silc-spitze", "silc-empfaenger"]);

  const createModal = modal(page, "Transaktion erstellen");
  await clickUntilVisible(
    page.getByRole("button", { name: "Transaktion erstellen" }),
    createModal,
  );

  await fillUntilValue(createModal.getByLabel("Wert"), "42");
  await fillUntilValue(
    createModal.getByLabel("Beschreibung"),
    "Belohnung für den Testeinsatz",
  );

  await pickFromSearch(
    page,
    createModal.getByRole("combobox", { name: "Citizens" }),
    "silc-empfaenger",
  );
  await expect(
    createModal.getByRole("link", { name: "silc-empfaenger" }),
  ).toBeVisible();

  await createModal
    .getByRole("button", { name: "Speichern", exact: true })
    .click();

  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  await expect(createModal).not.toBeVisible();

  await expect(handles).toHaveText(["silc-empfaenger", "silc-spitze"]);
  await expect(
    balancesTile(page).getByRole("row").filter({ hasText: "silc-empfaenger" }),
  ).toContainText("52");

  const transaction = await prisma.silcTransaction.findFirst({
    where: { receiverId: receiver.entity.id, value: 42 },
  });
  expect(transaction).toMatchObject({
    description: "Belohnung für den Testeinsatz",
    createdById: admin.entity.id,
  });
  const receiverEntity = await prisma.citizen.findUnique({
    where: { id: receiver.entity.id },
  });
  expect(receiverEntity?.silcBalance).toBe(52);
  expect(receiverEntity?.totalEarnedSilc).toBe(52);

  await page.goto("/app/silc/transactions");
  const transactionRow = page
    .getByRole("row")
    .filter({ hasText: "Belohnung für den Testeinsatz" });
  await expect(transactionRow).toBeVisible();
  await expect(transactionRow).toContainText("silc-empfaenger");

  await expectAuditEvents(prisma, ["SILC_TRANSACTION_CREATED"]);
  await page.goto("/app/system-log");
  await expect(
    page.getByText("SILC transaction created: 42 SILC").first(),
  ).toBeVisible();
  await expect(
    page.getByText("SILC_TRANSACTION_CREATED").first(),
  ).toBeVisible();
});

test('"Speichern und weitere Transaktion erstellen" keeps the modal open with a reset form', async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "silc-verwalter",
    permissionStrings: SILC_ADMIN_PERMISSIONS,
  });
  const receiver = await createCitizen(prisma, {
    handle: "silc-dauerempfaenger",
  });

  await signIn(admin.user);
  await page.goto("/app/silc/dashboard");

  const createModal = modal(page, "Transaktion erstellen");
  await clickUntilVisible(
    page.getByRole("button", { name: "Transaktion erstellen" }),
    createModal,
  );

  await fillUntilValue(createModal.getByLabel("Wert"), "10");

  await pickFromSearch(
    page,
    createModal.getByRole("combobox", { name: "Citizens" }),
    "silc-dauerempfaenger",
  );
  await expect(
    createModal.getByRole("link", { name: "silc-dauerempfaenger" }),
  ).toBeVisible();

  await expect(createModal.getByLabel("Wert")).toHaveValue("10");
  await createModal
    .getByRole("button", {
      name: "Speichern und weitere Transaktion erstellen",
    })
    .click();

  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  // The modal must stay open with a reset form (this rides on onSuccess
  // receiving the submitted FormData)
  await expect(createModal).toBeVisible();
  await expect(createModal.getByLabel("Wert")).toHaveValue("1");

  // The selected citizens live in React state and survive the reset, so a
  // plain save now creates a second transaction with the default value
  await createModal
    .getByRole("button", { name: "Speichern", exact: true })
    .click();
  await expect(createModal).not.toBeVisible();

  await expect
    .poll(() =>
      prisma.silcTransaction.count({
        where: { receiverId: receiver.entity.id },
      }),
    )
    .toBe(2);
  const receiverEntity = await prisma.citizen.findUnique({
    where: { id: receiver.entity.id },
  });
  expect(receiverEntity?.silcBalance).toBe(11);
});

test("an edit of a transaction recomputes the balance, and a delete soft deletes the transaction and reverts the balance", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "silc-verwalter",
    permissionStrings: SILC_ADMIN_PERMISSIONS,
  });
  const receiver = await createCitizen(prisma, { handle: "silc-empfaenger" });
  const transaction = await createSilcTransaction(prisma, {
    receiverId: receiver.entity.id,
    value: 42,
    description: "Fehlbuchung",
    createdById: admin.entity.id,
  });

  await signIn(admin.user);
  await page.goto("/app/silc/transactions");

  const transactionRow = page
    .getByRole("row")
    .filter({ hasText: "Fehlbuchung" });
  await expect(transactionRow).toBeVisible();

  const editModal = modal(page, "Transaktion bearbeiten");
  await clickUntilVisible(
    transactionRow.getByRole("button", { name: "Transaktion bearbeiten" }),
    editModal,
  );
  await fillUntilValue(editModal.getByLabel("Wert"), "17");
  await editModal.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByText(SAVED_TEXT)).toBeVisible();
  await expect(editModal).not.toBeVisible();
  await expect(
    transactionRow.getByRole("cell", { name: "17", exact: true }),
  ).toBeVisible();
  expect(
    await prisma.citizen.findUniqueOrThrow({
      where: { id: receiver.entity.id },
      select: { silcBalance: true, totalEarnedSilc: true },
    }),
  ).toEqual({ silcBalance: 17, totalEarnedSilc: 17 });
  await expect
    .poll(() =>
      prisma.auditEvent.findFirst({
        where: { type: "SILC_TRANSACTION_UPDATED" },
        select: { createdById: true, data: true },
      }),
    )
    .toEqual({
      createdById: admin.user.id,
      data: {
        transactionId: transaction.id,
        previousValue: 42,
        newValue: 17,
        previousDescription: "Fehlbuchung",
        newDescription: "Fehlbuchung",
        receiverId: receiver.entity.id,
      },
    });

  await clickUntilVisible(
    transactionRow.getByTitle("Löschen"),
    page.getByRole("alertdialog"),
  );
  await expect(page.getByText("Transaktion löschen?")).toBeVisible();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Löschen" })
    .click();

  await expect(page.getByText(DELETED_TEXT)).toBeVisible();
  await expect(transactionRow).not.toBeVisible();

  const deletedTransaction = await prisma.silcTransaction.findUnique({
    where: { id: transaction.id },
  });
  expect(deletedTransaction?.deletedAt).not.toBeNull();
  const receiverEntity = await prisma.citizen.findUnique({
    where: { id: receiver.entity.id },
  });
  expect(receiverEntity?.silcBalance).toBe(0);
  await expect
    .poll(() =>
      prisma.auditEvent.findFirst({
        where: { type: "SILC_TRANSACTION_DELETED" },
      }),
    )
    .not.toBeNull();

  await clickUntilUrl(
    page,
    page.getByText("Gelöscht", { exact: true }),
    /showDeleted=deleted/,
  );
  await expect(
    page.getByRole("row").filter({ hasText: "Fehlbuchung" }),
  ).toBeVisible();
});

test("the sort in the sidebar orders the balances table", async ({
  page,
  prisma,
  signIn,
}) => {
  const admin = await createCitizen(prisma, {
    handle: "silc-verwalter",
    permissionStrings: SILC_ADMIN_PERMISSIONS,
  });
  for (const [handle, value] of [
    ["silc-alpha", 5],
    ["silc-bravo", 30],
    ["silc-charlie", 10],
  ] as const) {
    const receiver = await createCitizen(prisma, { handle });
    await createSilcTransaction(prisma, {
      receiverId: receiver.entity.id,
      value,
    });
  }

  await signIn(admin.user);
  await page.goto("/app/silc/dashboard");

  const handles = balanceTableHandles(page);

  await expect(page.getByRole("combobox", { name: "Sortierung" })).toHaveValue(
    "Kontostand ↓",
  );
  await expect(handles).toHaveText([
    "silc-bravo",
    "silc-charlie",
    "silc-alpha",
  ]);

  await pickFilterOption(page, "Sortierung", "Kontostand ↑");
  await expect(page).toHaveURL(/sort=balance-asc/);
  await expect(handles).toHaveText([
    "silc-alpha",
    "silc-charlie",
    "silc-bravo",
  ]);

  await pickFilterOption(page, "Sortierung", "Citizen A - Z");
  await expect(page).toHaveURL(/sort=handle-asc/);
  await expect(handles).toHaveText([
    "silc-alpha",
    "silc-bravo",
    "silc-charlie",
  ]);
});
