import { expectAuditEvents } from "../fixtures/audit";
import { createCitizen, createMcpCitizen } from "../fixtures/factories";
import {
  clickUntilVisible,
  DELETED_TEXT,
  toggleLabel,
  waitForAppShellHydration,
} from "../fixtures/interactions";
import {
  modernMcpRequest,
  postMcpEndpoint,
  structuredContentOf,
  UNKNOWN_TOOL_ERROR_CODE,
} from "../fixtures/mcp-client";
import { MCP_CLIENT_HOST, MCP_CLIENT_NAME } from "../fixtures/oauth";
import { expect, test } from "../fixtures/test";

const CLIENTS_PAGE = "/app/ai-agents/clients";

test.describe("the app KI-Agenten", () => {
  test("the page shows the Claude plugin with the URLs of the environment", async ({
    page,
    prisma,
    signIn,
    stack,
  }) => {
    const citizen = await createMcpCitizen(prisma, { handle: "ki-agent" });
    await signIn(citizen.user);

    await page.goto("/app/ai-agents/claude-plugin");

    await expect(
      page.getByText(
        `claude plugin marketplace add ${stack.apiUrl}/ai-agents/claude/marketplace.json`,
        { exact: true },
      ),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "sam.zip" })).toHaveAttribute(
      "href",
      `${stack.apiUrl}/ai-agents/claude/sam.zip`,
    );
  });

  test("the page lists a connected client, and its disconnection stops the client", async ({
    page,
    prisma,
    request,
    stack,
    authorizeMcpClient,
  }) => {
    const citizen = await createMcpCitizen(prisma, { handle: "mcp-inhaber" });
    const authorization = await authorizeMcpClient(citizen.user);

    const callBefore = await postMcpEndpoint(
      request,
      stack,
      modernMcpRequest("tools/list"),
      authorization.accessToken,
    );
    expect(callBefore.status()).toBe(200);

    await page.goto(CLIENTS_PAGE);
    const clientRow = page
      .getByRole("row")
      .filter({ hasText: MCP_CLIENT_HOST });
    await expect(clientRow).toBeVisible();
    await expect(
      clientRow.getByText(MCP_CLIENT_NAME, { exact: true }),
    ).toBeVisible();

    const dialog = page.getByRole("alertdialog", { name: "Client trennen?" });
    await clickUntilVisible(
      clientRow.getByRole("button", { name: `${MCP_CLIENT_NAME} trennen` }),
      dialog,
    );
    await dialog.getByRole("button", { name: "Trennen" }).click();
    await expect(page.getByText(DELETED_TEXT)).toBeVisible();
    await expect(
      page.getByText("Du hast noch keinen Client verbunden."),
    ).toBeVisible();

    const callAfter = await postMcpEndpoint(
      request,
      stack,
      modernMcpRequest("tools/list"),
      authorization.accessToken,
    );
    expect(callAfter.status()).toBe(401);

    await expectAuditEvents(prisma, ["OAUTH_GRANT_REVOKED"]);
  });

  test("the own name and the tools of a client apply only to that client", async ({
    page,
    prisma,
    authorizeMcpClient,
    connectMcpClient,
  }) => {
    const citizen = await createMcpCitizen(prisma, {
      handle: "mcp-auswaehler",
    });
    const laptop = await connectMcpClient(
      (await authorizeMcpClient(citizen.user)).accessToken,
    );
    const desktop = await connectMcpClient(
      (await authorizeMcpClient(citizen.user)).accessToken,
    );

    await page.goto(CLIENTS_PAGE);
    await waitForAppShellHydration(page);
    const clientRows = page
      .getByRole("row")
      .filter({ hasText: MCP_CLIENT_HOST });
    await expect(clientRows).toHaveCount(2);

    // The list shows the newest client first, thus the laptop is second
    const renameDialog = page.getByRole("dialog", {
      name: "Client umbenennen",
    });
    await clickUntilVisible(
      clientRows
        .nth(1)
        .getByRole("button", { name: `${MCP_CLIENT_NAME} umbenennen` }),
      renameDialog,
    );
    await renameDialog.getByLabel("Name").fill("Laptop");
    await renameDialog.getByRole("button", { name: "Speichern" }).click();
    await expect(renameDialog).toBeHidden();
    const laptopRow = clientRows.filter({ hasText: "Laptop" });
    await expect(laptopRow).toBeVisible();

    const toolsDialog = page.getByRole("dialog", { name: "Tools bearbeiten" });
    await clickUntilVisible(
      laptopRow.getByRole("button", { name: "Tools von Laptop bearbeiten" }),
      toolsDialog,
    );
    const toolSwitch = page.getByRole("checkbox", {
      name: "Get a user",
    });
    await expect(toolSwitch).toBeChecked();
    await expect(
      toolsDialog.getByRole("checkbox", { name: "List the audit events" }),
    ).toHaveCount(0);

    await toggleLabel(toolsDialog, toolSwitch).click();
    await expect(toolSwitch).not.toBeChecked();
    await expect.poll(() => laptop.listToolNames()).not.toContain("get_user");
    await expect(laptop.callTool("get_user")).rejects.toMatchObject({
      code: UNKNOWN_TOOL_ERROR_CODE,
    });
    expect(await desktop.listToolNames()).toContain("get_user");

    await toggleLabel(toolsDialog, toolSwitch).click();
    await expect(toolSwitch).toBeChecked();
    await expect.poll(() => laptop.listToolNames()).toContain("get_user");
    expect((await laptop.callTool("get_user")).structuredContent).toMatchObject(
      { id: citizen.user.id },
    );

    // The switch of the group also turns off its tools
    await toggleLabel(
      toolsDialog,
      toolsDialog.getByRole("checkbox", { name: "Alle Tools: Benutzer" }),
    ).click();
    await expect(toolSwitch).toBeDisabled();
    await expect.poll(() => laptop.listToolNames()).not.toContain("get_user");

    await expectAuditEvents(prisma, ["OAUTH_GRANT_RENAMED", "SETTING_UPDATED"]);
  });

  test("only an admin in admin mode can enable admin mode for a client, and it gives the client all permissions", async ({
    page,
    prisma,
    authorizeMcpClient,
    connectMcpClient,
    enableAdminMode,
  }) => {
    const member = await createMcpCitizen(prisma, { handle: "mcp-mitglied" });
    const admin = await createMcpCitizen(prisma, {
      handle: "mcp-admin",
      admin: true,
    });
    const adminModeSwitch = page.getByRole("checkbox", {
      name: `Admin-Modus für ${MCP_CLIENT_NAME}`,
    });
    const clientRow = page
      .getByRole("row")
      .filter({ hasText: MCP_CLIENT_HOST });

    await authorizeMcpClient(member.user);
    await page.goto(CLIENTS_PAGE);
    await expect(clientRow).toBeVisible();
    await expect(adminModeSwitch).toHaveCount(0);

    const authorization = await authorizeMcpClient(admin.user);
    const client = await connectMcpClient(authorization.accessToken);
    expect((await client.callTool("get_user")).structuredContent).toMatchObject(
      { role: "admin", client: { admin_mode: false } },
    );

    await page.goto(CLIENTS_PAGE);
    await expect(clientRow).toBeVisible();
    await expect(adminModeSwitch).toHaveCount(0);

    await enableAdminMode();
    await page.goto(CLIENTS_PAGE);
    await expect(clientRow).toBeVisible();
    await waitForAppShellHydration(page);
    await expect(adminModeSwitch).not.toBeChecked();

    const toolsButton = clientRow.getByRole("button", {
      name: `Tools von ${MCP_CLIENT_NAME} bearbeiten`,
    });
    const toolsDialog = page.getByRole("dialog", { name: "Tools bearbeiten" });
    const adminToolSwitch = toolsDialog.getByRole("checkbox", {
      name: "List the audit events",
    });
    await clickUntilVisible(toolsButton, toolsDialog);
    await expect(adminToolSwitch).toHaveCount(0);
    await page.keyboard.press("Escape");
    await expect(toolsDialog).toBeHidden();

    await toggleLabel(page, adminModeSwitch).click();
    await expect(adminModeSwitch).toBeChecked();

    await clickUntilVisible(toolsButton, toolsDialog);
    await expect(adminToolSwitch).toBeChecked();

    await expect
      .poll(
        async () =>
          structuredContentOf(await client.callTool("get_user")).client,
      )
      .toMatchObject({ admin_mode: true });

    await expectAuditEvents(prisma, ["OAUTH_GRANT_ADMIN_MODE_UPDATED"]);
  });

  test("an admin who assumes a user sees the connected clients of that user", async ({
    page,
    context,
    prisma,
    signIn,
    authorizeMcpClient,
  }) => {
    const admin = await createCitizen(prisma, {
      handle: "mcp-vertreter",
      admin: true,
    });
    const target = await createMcpCitizen(prisma, {
      handle: "mcp-vertretener",
    });
    await authorizeMcpClient(target.user);
    await signIn(admin.user);
    await context.addCookies([
      {
        name: "assume_user",
        value: target.user.id,
        domain: "localhost",
        path: "/",
      },
    ]);

    await page.goto(CLIENTS_PAGE);
    await expect(page.getByText("Assuming mcp-vertretener")).toBeVisible();
    const clientRow = page
      .getByRole("row")
      .filter({ hasText: MCP_CLIENT_HOST });
    await expect(clientRow).toBeVisible();
    await expect(
      clientRow.getByRole("button", {
        name: `Tools von ${MCP_CLIENT_NAME} bearbeiten`,
      }),
    ).toBeVisible();
  });
});
