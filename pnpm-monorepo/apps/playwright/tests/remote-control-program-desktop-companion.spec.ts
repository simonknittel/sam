import type { Locator, Page } from "@playwright/test";
import type { PrismaClient } from "@sam-monorepo/database/client";
import {
  CAPABILITY_CATALOG,
  CONNECTOR_CATALOG,
  ConnectorId,
  DESKTOP_COMPANION_CLIENT_ID,
  DESKTOP_COMPANION_CONFIGURATION_PATH,
  REMOTE_CONTROL_PROGRAM_SCOPE,
  RuntimeKind,
} from "@sam-monorepo/domain";
import { randomUUID } from "node:crypto";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { createCitizen, MCP_USE_PERMISSION } from "../fixtures/factories";
import { clickUntilVisible } from "../fixtures/interactions";
import {
  LOG_ANALYZER_PAGE_PATH,
  LOG_ANALYZER_PERMISSIONS,
} from "../fixtures/log-analyzer";
import { modernMcpRequest, postMcpEndpoint } from "../fixtures/mcp-client";
import { requestConnectionToken } from "../fixtures/oauth";
import {
  REMOTE_CONTROL_PROGRAM_PERMISSION,
  sharingPopoverSection,
  SharingPopoverSection,
  sharingPopoverTab,
  sharingPopoverTrigger,
  showSharingPopoverSection,
} from "../fixtures/remote-control-program";
import { expect, test } from "../fixtures/test";
import {
  expectFlagPropagation,
  FLAG_PROPAGATION_TIMEOUT,
  setUnleashFlag,
  UNLEASH_FLAG,
} from "../fixtures/unleash";
import type { ServiceUrls } from "../setup/stack";

/**
 * The desktop companion in SAM: its OAuth login up to a connection token,
 * and its sub-tab in the sharing popover (see "Desktop companion" of
 * docs/architecture/remote-control-program/README.md). The program itself is not a part
 * of this repository: the tests do its requests.
 */

const RUNTIME_ID = "0b6f1d3e-2a4c-4e8f-9a1b-3c5d7e9f1a2b";

const OWNER_PERMISSIONS = [
  REMOTE_CONTROL_PROGRAM_PERMISSION,
  MCP_USE_PERMISSION,
];

const NO_PERMISSION_TEXT =
  "Du hast keine Berechtigung, das Remote Control Program zu nutzen";

/** The sub-tab of the desktop companion, after the read of the data of the server */
const showDesktopCompanionSection = async (page: Page) => {
  const runtimesTab = sharingPopoverTab(page, SharingPopoverSection.Runtimes);
  if (!(await runtimesTab.isVisible()))
    await clickUntilVisible(sharingPopoverTrigger(page), runtimesTab);

  const section = await showSharingPopoverSection(
    page,
    SharingPopoverSection.DesktopCompanion,
  );
  await expect(section.getByText("Lade die Daten …")).toHaveCount(0);
  return section;
};

/** A connector in the announcement, with the current versions of the catalog */
const toAnnouncedConnector = (connectorId: ConnectorId) => {
  const { id, version, capabilityIds } = CONNECTOR_CATALOG[connectorId];

  return {
    id,
    version,
    capabilities: capabilityIds.map((capabilityId) => ({
      id: capabilityId,
      version: CAPABILITY_CATALOG[capabilityId].version,
    })),
  };
};

const LOG_FILE_CONNECTOR = toAnnouncedConnector(ConnectorId.LogFile);

/**
 * Only the desktop companion has the gRPC connector. It announces no
 * capabilities: SAM takes them from the catalog.
 */
const GRPC_CONNECTOR = {
  ...toAnnouncedConnector(ConnectorId.Grpc),
  capabilities: [],
};

interface RuntimePresenceOptions {
  /** The sign-in of a desktop companion (its OAuth grant) */
  readonly oauthGrantId?: string;
  readonly grpcConnector?: typeof GRPC_CONNECTOR;
}

/**
 * The presence of a runtime whose local access layer lets `log_entries`
 * leave the machine, and for a desktop companion also the gRPC frames (the
 * rule of the gRPC connector). The relay service writes this row for a
 * connected runtime.
 */
const createRuntimePresence = (
  prisma: PrismaClient,
  ownerId: string,
  kind: RuntimeKind,
  { oauthGrantId, grpcConnector = GRPC_CONNECTOR }: RuntimePresenceOptions = {},
) => {
  const isDesktopCompanion = kind === RuntimeKind.desktop_companion;

  return prisma.remoteControlProgramRuntime.create({
    data: {
      runtimeId: randomUUID(),
      ownerId,
      kind,
      oauthGrantId,
      runtimeVersion: "0.1.0",
      connectedAt: new Date(),
      leaseExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
      announcement: {
        connectors: isDesktopCompanion
          ? [LOG_FILE_CONNECTOR, grpcConnector]
          : [LOG_FILE_CONNECTOR],
        local_access_layer: {
          capability_rules: [
            { capability_id: "log_entries", is_on: true, is_filtered: true },
          ],
          connector_rules: isDesktopCompanion
            ? [{ connector_id: ConnectorId.Grpc, is_on: true }]
            : [],
          action_rules: [],
        },
      },
    },
  });
};

/** The id of the only sign-in of the desktop companion of the user: its OAuth grant */
const findSignInId = async (prisma: PrismaClient, userId: string) =>
  (
    await prisma.oAuthGrant.findFirstOrThrow({
      where: { userId },
      select: { id: true },
    })
  ).id;

/** The newest release always has a program file of this name */
const DOWNLOAD_URL =
  "https://github.com/simonknittel/sam-desktop-companion/releases/latest/download/sam-desktop-companion.exe";

/** The text of the sub-tab without the flag of the soft launch */
const WITHOUT_FLAG_TEXT = /Es befindet sich eine Desktop-App in der Beta/;

/** The list of the sign-ins in the sub-tab of the desktop companion */
const signInItems = (section: Locator) =>
  section.getByRole("region", { name: "Anmeldungen" }).getByRole("listitem");

/** Like the program: a listener on a random port for the answer in the browser */
const startCallbackListener = async () => {
  const server = createServer((_request, response) => {
    response.end("The program has the answer");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;

  return {
    callbackUrl: `http://127.0.0.1:${port}/callback`,
    close: () => server.close(),
  };
};

const STATE = "state-of-the-program";

/** RFC 7636 appendix B */
const CODE_VERIFIER = "dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk";
const CODE_CHALLENGE = "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM";

/** The program opens this page in the browser of the user */
const createAuthorizationUrl = (
  { authUrl, apiUrl }: ServiceUrls,
  callbackUrl: string,
) => {
  const url = new URL("/authorize", authUrl);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: DESKTOP_COMPANION_CLIENT_ID,
    redirect_uri: callbackUrl,
    code_challenge: CODE_CHALLENGE,
    code_challenge_method: "S256",
    state: STATE,
    scope: REMOTE_CONTROL_PROGRAM_SCOPE,
    resource: `${apiUrl}/remote-control-program`,
  }).toString();

  return url.href;
};

test.describe("the login of the desktop companion", () => {
  test("the program finds the services, signs in through Discord and the consent, and gets a connection token until its sign-out", async ({
    page,
    prisma,
    request,
    stack,
  }) => {
    const owner = await createCitizen(prisma, {
      handle: "companion-nutzer",
      permissionStrings: OWNER_PERMISSIONS,
    });

    const configurationResponse = await request.get(
      DESKTOP_COMPANION_CONFIGURATION_PATH,
    );
    expect(await configurationResponse.json()).toEqual({
      issuer: stack.authUrl,
      resource: `${stack.apiUrl}/remote-control-program`,
      connection_token_url: `${stack.apiUrl}/remote-control-program/connection-token`,
    });

    const listener = await startCallbackListener();
    await page.goto(createAuthorizationUrl(stack, listener.callbackUrl));
    await page.getByRole("link", { name: "companion-nutzer" }).click();
    await expect(
      page.getByText("SAM Desktop Companion", { exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText("Du bist als companion-nutzer angemeldet"),
    ).toBeVisible();
    await page.getByRole("button", { name: "Erlauben" }).click();

    await page.waitForURL((url) => url.href.startsWith(listener.callbackUrl));
    listener.close();
    const answer = new URL(page.url()).searchParams;
    expect(answer.get("state")).toBe(STATE);
    expect(answer.get("iss")).toBe(stack.authUrl);

    const tokenResponse = await request.post(`${stack.authUrl}/token`, {
      form: {
        grant_type: "authorization_code",
        client_id: DESKTOP_COMPANION_CLIENT_ID,
        redirect_uri: listener.callbackUrl,
        code: answer.get("code") ?? "",
        code_verifier: CODE_VERIFIER,
      },
    });
    expect(tokenResponse.status()).toBe(200);
    const tokens = (await tokenResponse.json()) as {
      access_token: string;
      refresh_token: string;
    };

    const connection = await requestConnectionToken(
      request,
      stack,
      tokens.access_token,
      RUNTIME_ID,
    );
    expect(connection.status).toBe(200);
    // Single fields, thus a failure does not print the token
    expect(connection.body?.citizen_id).toBe(owner.entity.id);
    expect(connection.body?.relay_url).toMatch(/^wss?:\/\//);

    /** The token does not work on the MCP endpoint */
    const mcpResponse = await postMcpEndpoint(
      request,
      stack,
      modernMcpRequest("tools/list"),
      tokens.access_token,
    );
    expect(mcpResponse.status()).toBe(401);

    /** The sign-out of the program ends the connection */
    const revocation = await request.post(`${stack.authUrl}/revoke`, {
      form: {
        client_id: DESKTOP_COMPANION_CLIENT_ID,
        token: tokens.refresh_token,
      },
    });
    expect(revocation.status()).toBe(200);
    const connectionAfterSignOut = await requestConnectionToken(
      request,
      stack,
      tokens.access_token,
      RUNTIME_ID,
    );
    expect(connectionAfterSignOut.status).toBe(401);
    expect(connectionAfterSignOut.wwwAuthenticate).toContain(
      'error="invalid_token"',
    );
  });

  test("a user without remoteControlProgram;use gets the reason", async ({
    page,
    prisma,
    stack,
  }) => {
    await createCitizen(prisma, {
      handle: "companion-ohne-zugang",
      permissionStrings: [MCP_USE_PERMISSION],
    });

    await page.goto(
      createAuthorizationUrl(stack, "http://127.0.0.1:47613/callback"),
    );
    await page.getByRole("link", { name: "companion-ohne-zugang" }).click();

    await expect(page.getByText(NO_PERMISSION_TEXT)).toBeVisible();
    await expect(page.getByRole("button", { name: "Erlauben" })).toHaveCount(0);
    expect(await prisma.oAuthGrant.count()).toBe(0);
  });
});

test.describe("the sub-tab of the desktop companion", () => {
  test("lists the sign-ins of the desktop companion, and the sign-out ends one", async ({
    page,
    prisma,
    request,
    signIn,
    stack,
    authorizeDesktopCompanion,
  }) => {
    const owner = await createCitizen(prisma, {
      handle: "companion-abmelder",
      permissionStrings: OWNER_PERMISSIONS,
    });
    await signIn(owner.user);
    await page.goto("/app/dashboard");

    /** Without a log folder, the popover opens with the start, whose matrix opens the sub-tab */
    const start = sharingPopoverSection(page, SharingPopoverSection.Start);
    await clickUntilVisible(sharingPopoverTrigger(page), start);
    await start
      .getByRole("button", { name: "Desktop Companion", exact: true })
      .click();
    const section = sharingPopoverSection(
      page,
      SharingPopoverSection.DesktopCompanion,
    );
    await expect(section.getByText(WITHOUT_FLAG_TEXT)).toBeVisible();
    await expect(
      sharingPopoverTab(page, SharingPopoverSection.DesktopCompanion),
    ).toBeFocused();
    await expect(section.getByText("Lade die Daten …")).toHaveCount(0);
    await expect(
      section.getByRole("heading", { name: "Anmeldungen" }),
    ).toHaveCount(0);
    const openLink = (container: typeof section) =>
      container.getByRole("link", { name: "Desktop Companion öffnen" });
    /** Without a sign-in, the owner has no program that the link could open */
    await expect(openLink(section)).toHaveCount(0);

    const authorization = await authorizeDesktopCompanion(owner.user);
    await page.goto("/app/dashboard");
    const signedInSection = await showDesktopCompanionSection(page);
    const signIns = signInItems(signedInSection);
    await expect(signIns).toHaveCount(1);
    await expect(signIns).toContainText("Chrome");
    await expect(signIns).toContainText("Offline");
    await expect(openLink(signedInSection)).toHaveAttribute(
      "href",
      "sam-desktop-companion://open",
    );

    await signIns.getByRole("button", { name: "Abmelden" }).click();
    const confirmation = page.getByRole("alertdialog", {
      name: "Desktop Companion abmelden?",
    });
    await confirmation.getByRole("button", { name: "Abmelden" }).click();
    await expect(confirmation).toHaveCount(0);
    await expect(
      signedInSection.getByRole("heading", { name: "Anmeldungen" }),
    ).toHaveCount(0);

    const connection = await requestConnectionToken(
      request,
      stack,
      authorization.accessToken,
      RUNTIME_ID,
    );
    expect(connection.status).toBe(401);
  });

  test("offers the download with the beta label only with the flag of the soft launch", async ({
    page,
    prisma,
    signIn,
  }) => {
    // The popover reads its data each 5 seconds, thus it gets the new flag
    // without a reload
    test.setTimeout(FLAG_PROPAGATION_TIMEOUT * 3);

    const owner = await createCitizen(prisma, {
      handle: "companion-download",
      permissionStrings: OWNER_PERMISSIONS,
    });
    await signIn(owner.user);
    const userScope = { userId: owner.user.id };
    const downloadLink = (section: Locator) =>
      section.getByRole("link", { name: "Für Windows herunterladen" });

    await setUnleashFlag(
      UNLEASH_FLAG.EnableDesktopCompanionDownload,
      false,
      userScope,
    );
    await page.goto("/app/dashboard");
    const section = await showDesktopCompanionSection(page);
    await expectFlagPropagation(
      section.getByText(WITHOUT_FLAG_TEXT),
    ).toBeVisible();
    await expect(downloadLink(section)).toHaveCount(0);
    await expect(section.getByText("Aktuell in Beta")).toHaveCount(0);

    await setUnleashFlag(
      UNLEASH_FLAG.EnableDesktopCompanionDownload,
      true,
      userScope,
    );
    await expectFlagPropagation(downloadLink(section)).toHaveAttribute(
      "href",
      DOWNLOAD_URL,
    );
    await expect(section.getByText(WITHOUT_FLAG_TEXT)).toHaveCount(0);
    await expect(
      section.getByText("Aktuell in Beta", { exact: true }),
    ).toBeVisible();
    // Decision 3: SAM offers only the Windows program
    await expect(section).not.toContainText("Linux");
  });

  test("shows the sign-in of a connected desktop companion as online and no other browser, and the Log Analyzer then asks for no log folder", async ({
    page,
    prisma,
    authorizeDesktopCompanion,
  }) => {
    const owner = await createCitizen(prisma, {
      handle: "companion-log-analyzer",
      permissionStrings: LOG_ANALYZER_PERMISSIONS,
    });
    await authorizeDesktopCompanion(owner.user);
    await page.goto(LOG_ANALYZER_PAGE_PATH);
    await expect(
      page.getByText("braucht das Remote Control Program deinen Log-Ordner"),
    ).toBeVisible();
    await expect(sharingPopoverTrigger(page)).toHaveAccessibleName(
      "Remote Control Program",
    );

    await createRuntimePresence(
      prisma,
      owner.entity.id,
      RuntimeKind.desktop_companion,
      { oauthGrantId: await findSignInId(prisma, owner.user.id) },
    );
    await createRuntimePresence(prisma, owner.entity.id, RuntimeKind.browser);
    await page.reload();
    // The online desktop companion gives the green dot of the item of the popover
    await expect(sharingPopoverTrigger(page)).toHaveAccessibleName(
      "Remote Control Program: Runtime verbunden",
    );

    const section = await showDesktopCompanionSection(page);
    const signIns = signInItems(section);
    await expect(signIns).toHaveCount(1);
    await expect(signIns).toContainText("Online");
    await expect(signIns).not.toContainText("Bitte aktualisiere");

    // After the presence of the desktop companion is loaded: the own entries
    // come from it, thus no note asks for the folder of this browser
    await expect(
      page.getByText("braucht das Remote Control Program deinen Log-Ordner"),
    ).toHaveCount(0);
  });

  test("asks for an update when an active connector has an old version", async ({
    page,
    prisma,
    authorizeDesktopCompanion,
  }) => {
    const owner = await createCitizen(prisma, {
      handle: "companion-veraltet",
      permissionStrings: LOG_ANALYZER_PERMISSIONS,
    });
    await authorizeDesktopCompanion(owner.user);
    await createRuntimePresence(
      prisma,
      owner.entity.id,
      RuntimeKind.desktop_companion,
      {
        oauthGrantId: await findSignInId(prisma, owner.user.id),
        grpcConnector: {
          ...GRPC_CONNECTOR,
          version: 1,
        },
      },
    );

    await page.goto(LOG_ANALYZER_PAGE_PATH);
    const signIn = signInItems(await showDesktopCompanionSection(page));
    await expect(signIn).toContainText("Online");
    await expect(signIn).toContainText(
      "Bitte aktualisiere den Desktop Companion.",
    );
  });
});
