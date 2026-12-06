import type { Locator, Page } from "@playwright/test";
import type { PrismaClient } from "@sam-monorepo/database/client";
import {
  CAPABILITY_CATALOG,
  CONNECTOR_CATALOG,
  ConnectorId,
  RuntimeKind,
} from "@sam-monorepo/domain";
import { randomUUID } from "node:crypto";
import { createCitizen, MCP_USE_PERMISSION } from "../fixtures/factories";
import { clickUntilVisible } from "../fixtures/interactions";
import {
  LOG_ANALYZER_PAGE_PATH,
  LOG_ANALYZER_PERMISSIONS,
} from "../fixtures/log-analyzer";
import { modernMcpRequest, postMcpEndpoint } from "../fixtures/mcp-client";
import {
  buildAuthorizationUrl,
  createPkcePair,
  createState,
  getDesktopCompanionClientId,
  readRemoteControlProgramMetadata,
  REMOTE_CONTROL_PROGRAM_SCOPE,
  requestConnectionTokenWithAccessToken,
} from "../fixtures/oauth";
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

/**
 * The desktop companion in SAM: its OAuth login up to a connection token,
 * and its sub-tab in the sharing popover (see "Desktop companion" of
 * docs/remote-control-program/README.md). The program itself is not a part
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
 * leave the machine, and for a desktop companion also the gRPC frames (one
 * switch: a rule for each capability of the gRPC connector). The relay
 * service writes this row for a connected runtime.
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
      // Version 4 adds the gRPC frames
      protocolVersion: isDesktopCompanion ? 4 : 2,
      connectedAt: new Date(),
      leaseExpiresAt: new Date(Date.now() + 10 * 60 * 1000),
      announcement: {
        connectors: isDesktopCompanion
          ? [LOG_FILE_CONNECTOR, grpcConnector]
          : [LOG_FILE_CONNECTOR],
        local_access_layer: {
          capability_rules: [
            { capability_id: "log_entries", is_on: true, is_filtered: true },
            ...(isDesktopCompanion
              ? CONNECTOR_CATALOG[ConnectorId.Grpc].capabilityIds.map(
                  (capabilityId) => ({
                    capability_id: capabilityId,
                    is_on: true,
                    is_filtered: false,
                  }),
                )
              : []),
          ],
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
const PLANNED_TEXT = /Geplant ist die Entwicklung/;

/** The list of the sign-ins in the sub-tab of the desktop companion */
const signInItems = (section: Locator) =>
  section.getByRole("region", { name: "Anmeldungen" }).getByRole("listitem");

test.describe("the OAuth login of the desktop companion", () => {
  test("the metadata names the resource of the Remote Control Program and the document of the desktop companion", async ({
    request,
  }) => {
    const { issuer, resource } =
      await readRemoteControlProgramMetadata(request);
    expect(resource).toBe(new URL("/api/remote-control-program", issuer).href);

    const serverResponse = await request.get(
      "/.well-known/oauth-authorization-server",
    );
    expect(await serverResponse.json()).toMatchObject({
      scopes_supported: ["mcp", REMOTE_CONTROL_PROGRAM_SCOPE],
    });

    const clientId = getDesktopCompanionClientId(issuer);
    const documentResponse = await request.get(new URL(clientId).pathname);
    expect(documentResponse.status()).toBe(200);
    expect(await documentResponse.json()).toMatchObject({
      client_id: clientId,
      client_name: "SAM Desktop Companion",
      redirect_uris: ["http://127.0.0.1/callback"],
      token_endpoint_auth_method: "none",
      grant_types: ["authorization_code", "refresh_token"],
    });
  });

  test("the desktop companion signs in on the consent page and gets connection tokens until its log-out", async ({
    page,
    prisma,
    request,
    authorizeDesktopCompanion,
  }) => {
    const owner = await createCitizen(prisma, {
      handle: "companion-nutzer",
      permissionStrings: OWNER_PERMISSIONS,
    });

    const authorization = await authorizeDesktopCompanion(owner.user, {
      beforeApprove: async (consentPage) => {
        await expect(
          consentPage.getByText("SAM Desktop Companion", { exact: true }),
        ).toBeVisible();
        await expect(
          consentPage.getByText(
            "sich als Runtime mit dem Remote Control Program verbinden",
          ),
        ).toBeVisible();
        await expect(
          consentPage.getByRole("button", { name: "Tools auswählen" }),
        ).toHaveCount(0);
      },
    });
    expect(authorization.tokenResponse.scope).toBe(
      REMOTE_CONTROL_PROGRAM_SCOPE,
    );

    /** The token of the Remote Control Program does not work on the MCP endpoint */
    const mcpResponse = await postMcpEndpoint(
      request,
      modernMcpRequest("tools/list"),
      authorization.accessToken,
    );
    expect(mcpResponse.status()).toBe(401);

    const connection = await requestConnectionTokenWithAccessToken(
      request,
      authorization.accessToken,
      RUNTIME_ID,
    );
    expect(connection.status).toBe(200);
    // Single fields, thus a failure does not print the token
    expect(connection.body?.handle).toBe("companion-nutzer");
    expect(connection.body?.citizen_id).toEqual(expect.any(String));
    expect(connection.body?.relay_url).toMatch(/^wss?:\/\//);

    /** The app KI-Agenten lists only the clients of the MCP server */
    await page.goto("/app/ai-agents/clients");
    await expect(
      page
        .locator("#main-content")
        .getByText("Du hast noch keinen Client verbunden."),
    ).toBeVisible();

    /** The log-out of the program revokes the grant */
    expect(await authorization.revoke(authorization.refreshToken)).toBe(200);
    const connectionAfterLogOut = await requestConnectionTokenWithAccessToken(
      request,
      authorization.accessToken,
      RUNTIME_ID,
    );
    expect(connectionAfterLogOut.status).toBe(401);
    expect(connectionAfterLogOut.wwwAuthenticate).toContain(
      'error="invalid_token"',
    );
    // The route checks the token before the body
    expect(
      (
        await requestConnectionTokenWithAccessToken(
          request,
          authorization.accessToken,
          "not-a-runtime-id",
        )
      ).status,
    ).toBe(401);
    const refresh = await authorization.refresh(authorization.refreshToken);
    expect(refresh.error).toBe("invalid_grant");
  });

  test("the consent needs remoteControlProgram;use, and an MCP client cannot get the resource", async ({
    page,
    prisma,
    request,
    signIn,
    stack,
    cimdServer,
  }) => {
    const { issuer, resource } =
      await readRemoteControlProgramMetadata(request);
    const consentUrl = (clientId: string) =>
      buildAuthorizationUrl(stack.baseURL, {
        clientId,
        codeChallenge: createPkcePair().challenge,
        state: createState(),
        resource,
        scope: REMOTE_CONTROL_PROGRAM_SCOPE,
      });
    const allowButton = page.getByRole("button", { name: "Erlauben" });

    const mcpUser = await createCitizen(prisma, {
      handle: "companion-ohne-zugang",
      permissionStrings: [MCP_USE_PERMISSION],
    });
    await signIn(mcpUser.user);
    await page.goto(consentUrl(getDesktopCompanionClientId(issuer)));
    await expect(page.getByText(NO_PERMISSION_TEXT)).toBeVisible();
    await expect(allowButton).toHaveCount(0);

    const owner = await createCitizen(prisma, {
      handle: "companion-mcp-client",
      permissionStrings: OWNER_PERMISSIONS,
    });
    await signIn(owner.user);
    await page.goto(consentUrl(cimdServer.clientId));
    await expect(
      page.getByText(
        "Die Anfrage der Anwendung ist ungültig: The client cannot get tokens for this resource",
      ),
    ).toBeVisible();
    await expect(allowButton).toHaveCount(0);
    expect(await prisma.oAuthGrant.count()).toBe(0);
  });
});

test.describe("the sub-tab of the desktop companion", () => {
  test("lists the sign-ins of the desktop companion, and the sign-out ends one", async ({
    page,
    prisma,
    request,
    signIn,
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
    await expect(section.getByText(PLANNED_TEXT)).toBeVisible();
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

    const connection = await requestConnectionTokenWithAccessToken(
      request,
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
    await expectFlagPropagation(section.getByText(PLANNED_TEXT)).toBeVisible();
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
    await expect(section.getByText(PLANNED_TEXT)).toHaveCount(0);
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
