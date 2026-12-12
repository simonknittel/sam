import type {
  Citizen,
  EventDiscordPublishTarget,
  Prisma,
  PrismaClient,
  Role,
  User,
  VariantStatus,
  WikiPage,
} from "@sam-monorepo/database/client";
import {
  AccessGrantGranteeKind,
  AccessGrantLevel,
  EventSource,
  EventTemplateAccessType,
  EventVisibility,
  FlowNodeMarkdownPosition,
  FlowNodeType,
  FlowRoleAccessType,
  OrganizationMembershipType,
  OrganizationMembershipVisibility,
  UserRole,
  WikiPageEditability,
  WikiPageEventScope,
  WikiPageNamespace,
  WikiPageSidebarMode,
  WikiPageUploadKind,
  WikiPageVisibility,
} from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  AccessLevel,
  BriefingAudienceKind,
  buildBriefingRootPageSeed,
  CapabilityId,
  CONNECTOR_CATALOG,
  ConnectorId,
  findGrpcFrameMapping,
  GranteeKind,
  GrantOperation,
  mapEventManagersToGrants,
  mapEventTemplateRoleAccessToGrants,
  mapEventVisibilityToGrants,
  mapEventWikiScopesToFields,
  mergeAccessGrants,
  prepareLogEntryLine,
  SettingKey,
  toBriefingPageAccessFields,
  WALLET_BALANCE_CAPABILITY,
  type AccessGrant,
  type LogAnalyzerEntryType,
} from "@sam-monorepo/domain";
import { randomBytes, randomUUID } from "node:crypto";

export const ONE_MINUTE_MS = 60 * 1000;
export const ONE_HOUR_MS = 60 * ONE_MINUTE_MS;
export const ONE_DAY_MS = 24 * ONE_HOUR_MS;

/** Far enough ahead that sign-up is still open */
export const futureEvent = () => ({
  startTime: new Date(Date.now() + ONE_DAY_MS),
  endTime: new Date(Date.now() + ONE_DAY_MS + 2 * ONE_HOUR_MS),
});

/**
 * The base permission every signed-in user needs to get past the clearance
 * gate (see requireAuthenticationPage).
 */
const LOGIN_PERMISSION = "login;manage";

export interface TestCitizen {
  readonly user: User;
  readonly entity: Citizen;
  readonly role: Role;
}

interface CreateCitizenOptions {
  readonly handle: string;
  readonly permissionStrings?: readonly string[];
  /**
   * Pass `false` for a new member who waits for the clearance: such a citizen
   * sees only the clearance page.
   */
  readonly canLogIn?: boolean;
  /** Takes effect only after enableAdminMode() */
  readonly admin?: boolean;
  /**
   * Features which treat older content as not new to a citizen (the changelog,
   * tasks and events) read this.
   */
  readonly emailVerified?: Date;
  /**
   * A past date by default, so that the dashboard shows no welcome banner.
   * `null`: the citizen opens the app for the first time.
   */
  readonly welcomedAt?: Date | null;
  /**
   * The status of the last Discord login. Enabled by default, so that an
   * admin and the sensitive permissions pass the gate of the two-factor
   * authentication.
   */
  readonly discordTwoFactorEnabled?: boolean | null;
}

const WELCOMED_LONG_AGO = new Date("2020-01-01T00:00:00Z");

export const createCitizen = async (
  prisma: PrismaClient,
  {
    handle,
    permissionStrings = [],
    canLogIn = true,
    admin = false,
    emailVerified = new Date(),
    welcomedAt = WELCOMED_LONG_AGO,
    discordTwoFactorEnabled = true,
  }: CreateCitizenOptions,
): Promise<TestCitizen> => {
  const suffix = randomUUID().slice(0, 8);
  const discordId = randomUUID();

  const user = await prisma.user.create({
    data: {
      name: handle,
      email: `${handle}-${suffix}@example.com`,
      emailVerified,
      role: admin ? UserRole.ADMIN : null,
      discordTwoFactorEnabled,
      accounts: {
        create: {
          type: "oauth",
          provider: "discord",
          providerAccountId: discordId,
        },
      },
    },
  });

  const entity = await prisma.citizen.create({
    data: {
      discordId,
      handle,
      userId: user.id,
      welcomedAt,
    },
  });

  const role = await createRole(prisma, {
    name: `${handle}-role-${suffix}`,
    permissionStrings: [
      ...(canLogIn ? [LOGIN_PERMISSION] : []),
      ...permissionStrings,
    ],
  });
  await assignRole(prisma, entity, role);

  return { user, entity, role };
};

/** See `redactEmailAddress()` of the domain package */
export const redactedEmailOf = (user: User) => {
  const localPart = user.email?.split("@")[0] ?? "";
  return `${localPart.at(0)}***${localPart.at(-1)}@e***e.com`;
};

export const MCP_USE_PERMISSION = "mcp;use";

export const createMcpCitizen = (
  prisma: PrismaClient,
  { permissionStrings = [], ...options }: CreateCitizenOptions,
) =>
  createCitizen(prisma, {
    ...options,
    permissionStrings: [MCP_USE_PERMISSION, ...permissionStrings],
  });

interface CreateUserWithoutCitizenOptions {
  readonly name: string;
  readonly admin?: boolean;
}

/**
 * `session.entity` stays null. Such a user gets no permissions from roles, so
 * only an admin in admin mode gets past the clearance gate.
 */
export const createUserWithoutCitizen = (
  prisma: PrismaClient,
  { name, admin = false }: CreateUserWithoutCitizenOptions,
) =>
  prisma.user.create({
    data: {
      name,
      email: `${name}-${randomUUID().slice(0, 8)}@example.com`,
      emailVerified: new Date(),
      role: admin ? UserRole.ADMIN : null,
      discordTwoFactorEnabled: true,
      accounts: {
        create: {
          type: "oauth",
          provider: "discord",
          providerAccountId: randomUUID(),
        },
      },
    },
  });

interface CreateRoleOptions {
  readonly name?: string;
  readonly permissionStrings?: readonly string[];
  readonly maxLevel?: number;
}

export const createRole = async (
  prisma: PrismaClient,
  { name, permissionStrings = [], maxLevel }: CreateRoleOptions = {},
) =>
  prisma.role.create({
    data: {
      name: name ?? `role-${randomUUID().slice(0, 8)}`,
      maxLevel,
      permissionStrings: {
        create: permissionStrings.map((permissionString) => ({
          permissionString,
        })),
      },
    },
  });

interface CreateRoleTagOptions {
  readonly name?: string;
  readonly description?: string;
  readonly roles?: readonly Pick<Role, "id">[];
}

export const createRoleTag = async (
  prisma: PrismaClient,
  { name, description, roles = [] }: CreateRoleTagOptions = {},
) =>
  prisma.roleTag.create({
    data: {
      name: name ?? `tag-${randomUUID().slice(0, 8)}`,
      description,
      roles: { create: roles.map((role) => ({ roleId: role.id })) },
    },
  });

interface AssignRoleOptions {
  readonly currentLevel?: number;
}

export const assignRole = (
  prisma: PrismaClient,
  entity: Pick<Citizen, "id">,
  role: Pick<Role, "id">,
  { currentLevel }: AssignRoleOptions = {},
) =>
  prisma.roleAssignment.create({
    data: {
      citizenId: entity.id,
      roleId: role.id,
      currentLevel,
    },
  });

/**
 * `ship;read`, because the lineup page loads the viewer's own ships for the
 * requirement checks: without it the whole tab is forbidden.
 */
export const LINEUP_PERMISSIONS = ["event;read", "ship;read"];

interface TiptapNode {
  readonly type: string;
  readonly attrs?: Readonly<Record<string, unknown>>;
  readonly content?: readonly TiptapNode[];
  readonly text?: string;
}

export const wikiParagraph = (text: string): TiptapNode => ({
  type: "paragraph",
  content: [{ type: "text", text }],
});

export const wikiHeading = (level: number, text: string): TiptapNode => ({
  type: "heading",
  attrs: { level },
  content: [{ type: "text", text }],
});

/**
 * A generic website embed — the kind the iframe allowlist of the wiki
 * settings decides about. The dedicated providers (YouTube, Twitch, …) carry
 * their host patterns in the wiki-editor package and never consult the
 * allowlist.
 */
export const wikiEmbed = (src: string): TiptapNode => ({
  type: "wikiEmbed",
  attrs: { provider: "iframe", src },
});

export const wikiDocument = (...blocks: readonly TiptapNode[]): TiptapNode => ({
  type: "doc",
  content: blocks,
});

const extractText = (node: TiptapNode): string =>
  [node.text ?? "", ...(node.content ?? []).map(extractText)]
    .filter(Boolean)
    .join(" ");

const ACCESS_GRANT_GRANTEE_KINDS: Record<
  AccessGranteeKind,
  AccessGrantGranteeKind
> = {
  [AccessGranteeKind.Citizen]: AccessGrantGranteeKind.citizen,
  [AccessGranteeKind.Role]: AccessGrantGranteeKind.role,
  [AccessGranteeKind.Everyone]: AccessGrantGranteeKind.everyone,
  [AccessGranteeKind.EventViewers]: AccessGrantGranteeKind.event_viewers,
  [AccessGranteeKind.EventParticipants]:
    AccessGrantGranteeKind.event_participants,
  [AccessGranteeKind.EventManagers]: AccessGrantGranteeKind.event_managers,
  [AccessGranteeKind.Position]: AccessGrantGranteeKind.position,
};

const ACCESS_GRANT_LEVELS: Record<AccessLevel, AccessGrantLevel> = {
  [AccessLevel.View]: AccessGrantLevel.view,
  [AccessLevel.Edit]: AccessGrantLevel.edit,
  [AccessLevel.Manage]: AccessGrantLevel.manage,
};

/**
 * The rows of the grants for a nested `accessGrants: { create }`, as the
 * application writes them (see `toAccessGrantGranteeColumns()`)
 */
export const toAccessGrantRows = (grants: readonly AccessGrant[]) =>
  grants.map(({ grantee, level }) => ({
    granteeKind: ACCESS_GRANT_GRANTEE_KINDS[grantee.kind],
    granteeCitizenId:
      grantee.kind === AccessGranteeKind.Citizen ? grantee.citizenId : null,
    granteeRoleId:
      grantee.kind === AccessGranteeKind.Role ? grantee.roleId : null,
    granteePositionId:
      grantee.kind === AccessGranteeKind.Position ? grantee.positionId : null,
    level: ACCESS_GRANT_LEVELS[level],
  }));

export const roleGrant = (roleId: string, level: AccessLevel): AccessGrant => ({
  grantee: { kind: AccessGranteeKind.Role, roleId },
  level,
});

export const citizenGrant = (
  citizenId: string,
  level: AccessLevel,
): AccessGrant => ({
  grantee: { kind: AccessGranteeKind.Citizen, citizenId },
  level,
});

interface CreateWikiPageOptions {
  readonly title: string;
  readonly parentId?: string;
  /**
   * PUBLIC is the "everyone" View grant of a top-level page (see
   * `wikiPagePublicVisibility.ts` of the application)
   */
  readonly visibility?: WikiPageVisibility;
  readonly editability?: WikiPageEditability;
  readonly sidebarMode?: WikiPageSidebarMode;
  readonly content?: TiptapNode;
  readonly ownerId?: string;
  readonly sortOrder?: number;
  /** View grants count only with the visibility RESTRICTED, Edit grants only with the editability RESTRICTED */
  readonly grants?: readonly AccessGrant[];
}

export const createWikiPage = (
  prisma: PrismaClient,
  {
    title,
    parentId,
    visibility = WikiPageVisibility.INHERIT,
    editability = WikiPageEditability.INHERIT,
    sidebarMode = WikiPageSidebarMode.VISIBLE,
    content,
    ownerId,
    sortOrder = 0,
    grants = [],
  }: CreateWikiPageOptions,
) =>
  prisma.wikiPage.create({
    data: {
      title,
      // Cosmetic only — pages are resolved by id
      slug: title
        .toLowerCase()
        .replaceAll(/[^a-z0-9]+/g, "-")
        .replaceAll(/^-|-$/g, ""),
      parentId,
      visibility,
      editability,
      sidebarMode,
      content: content ? JSON.parse(JSON.stringify(content)) : undefined,
      searchText: content ? extractText(content) : "",
      ownerId,
      sortOrder,
      accessGrants: { create: toAccessGrantRows(grants) },
    },
  });

export const createWikiTag = async (
  prisma: PrismaClient,
  page: Pick<WikiPage, "id">,
  name: string,
) => {
  const tag = await prisma.wikiTag.create({
    data: {
      name,
      pages: {
        create: {
          pageId: page.id,
        },
      },
    },
  });

  // tagsText is denormalized for the full-text search index and normally
  // kept in sync by updateWikiPageTags
  const assignments = await prisma.wikiPageTag.findMany({
    where: { pageId: page.id },
    include: { tag: true },
  });
  await prisma.wikiPage.update({
    where: { id: page.id },
    data: {
      tagsText: assignments.map((assignment) => assignment.tag.name).join(" "),
    },
  });

  return tag;
};

interface CreateOnSiteNotificationOptions {
  readonly citizenId: string;
  readonly notificationType?: string;
  readonly payload?: Prisma.InputJsonValue;
  readonly payloadVersion?: number;
  readonly createdAt?: Date;
  readonly readAt?: Date | null;
  readonly archivedAt?: Date | null;
}

export const createOnSiteNotification = (
  prisma: PrismaClient,
  {
    citizenId,
    notificationType = "event_created",
    payload = { eventId: "test-event", eventName: "Operation Testlauf" },
    payloadVersion = 1,
    createdAt,
    readAt = null,
    archivedAt = null,
  }: CreateOnSiteNotificationOptions,
) =>
  prisma.onSiteNotification.create({
    data: {
      citizenId,
      notificationType,
      payload,
      payloadVersion,
      createdAt,
      readAt,
      archivedAt,
    },
  });

interface CreateOnSiteNotificationsOptions {
  readonly citizenId: string;
  readonly count: number;
  readonly readAt?: Date | null;
}

export const createOnSiteNotifications = (
  prisma: PrismaClient,
  { citizenId, count, readAt = null }: CreateOnSiteNotificationsOptions,
) => {
  const now = Date.now();

  return prisma.onSiteNotification.createMany({
    data: Array.from({ length: count }, (unused, index) => ({
      citizenId,
      notificationType: "event_created",
      payload: {
        eventId: `evt-${index + 1}`,
        eventName: `Event ${index + 1}`,
      },
      payloadVersion: 1,
      createdAt: new Date(now - (index + 1) * 1_000),
      readAt,
    })),
  });
};

/** Prisma refuses null in the compound unique key, thus no upsert */
const setAdminSetting = (
  prisma: PrismaClient,
  key: SettingKey,
  value: string | string[],
) =>
  prisma.$transaction([
    prisma.setting.deleteMany({
      where: { key, citizenId: null, oauthGrantId: null },
    }),
    prisma.setting.create({ data: { key, value } }),
  ]);

export const setWikiFeaturedPages = (
  prisma: PrismaClient,
  pageIds: readonly string[],
) => setAdminSetting(prisma, SettingKey.WikiFeaturedPageIds, [...pageIds]);

export const setWikiDashboardPage = (prisma: PrismaClient, pageId: string) =>
  setAdminSetting(prisma, SettingKey.WikiDashboardPageId, pageId);

export const setHumanResourcesRoles = (
  prisma: PrismaClient,
  roleIds: readonly string[],
) => setAdminSetting(prisma, SettingKey.HumanResourcesRoleIds, [...roleIds]);

interface CreateSilcTransactionOptions {
  readonly receiverId: string;
  readonly value: number;
  readonly description?: string;
  readonly createdById?: string;
}

/**
 * The balance columns get the same result as from `updateSilcBalances()` of the
 * domain package.
 */
export const createSilcTransaction = async (
  prisma: PrismaClient,
  { receiverId, value, description, createdById }: CreateSilcTransactionOptions,
) => {
  const transaction = await prisma.silcTransaction.create({
    data: { receiverId, value, description, createdById },
  });

  await prisma.citizen.update({
    where: { id: receiverId },
    data: {
      silcBalance: { increment: value },
      ...(value > 0 ? { totalEarnedSilc: { increment: value } } : {}),
    },
  });

  return transaction;
};

interface CreateEventOptions {
  readonly name: string;
  /** Managing rights key off this. */
  readonly discordCreatorId: string;
  readonly startTime: Date;
  readonly lineupEnabled?: boolean;
  readonly location?: string;
}

interface ManagerGrantsOptions {
  readonly citizenIds?: readonly string[];
  readonly roleIds?: readonly string[];
}

/** The Manage grants of an item: its managers next to the owner */
const managerGrants = ({
  citizenIds = [],
  roleIds = [],
}: ManagerGrantsOptions): AccessGrant[] => [
  ...mapEventManagersToGrants(citizenIds),
  ...roleIds.map((roleId): AccessGrant => ({
    grantee: { kind: AccessGranteeKind.Role, roleId },
    level: AccessLevel.Manage,
  })),
];

export const managerGrantRows = (options: ManagerGrantsOptions) =>
  toAccessGrantRows(managerGrants(options));

interface BriefingPageAccessOptions {
  readonly readScope?: WikiPageEventScope;
  readonly readScopePositionId?: string | null;
  readonly editScope?: WikiPageEventScope;
}

/**
 * The settings and the grants of a briefing page from the audiences of the
 * briefing dialog, with the old scope columns of the transition
 */
export const briefingPageAccessData = ({
  readScope = WikiPageEventScope.INHERIT,
  readScopePositionId = null,
  editScope = WikiPageEventScope.INHERIT,
}: BriefingPageAccessOptions) => {
  const { visibility, editability, grants } = mapEventWikiScopesToFields({
    eventReadScope: readScope,
    eventReadScopePositionId: readScopePositionId,
    eventEditScope: editScope,
    eventEditScopePositionId: null,
  });

  return {
    eventReadScope: readScope,
    eventReadScopePositionId: readScopePositionId,
    eventEditScope: editScope,
    visibility,
    editability,
    accessGrants: { create: toAccessGrantRows(grants) },
  };
};

/**
 * discordImage stays unset on purpose: it would make the page fetch from the
 * Discord CDN.
 */
export const createEvent = async (
  prisma: PrismaClient,
  {
    name,
    discordCreatorId,
    startTime,
    lineupEnabled,
    location,
  }: CreateEventOptions,
) => {
  /** The Discord sync makes the citizen of the Discord creator the owner */
  const creator = await prisma.citizen.findFirst({
    where: { discordId: discordCreatorId },
    select: { id: true },
  });

  return prisma.event.create({
    data: {
      source: EventSource.DISCORD,
      discordId: randomUUID(),
      discordCreatorId,
      name,
      startTime,
      lineupEnabled,
      location,
      discordGuildId: "playwright-guild",
      createdById: creator?.id ?? null,
      ownerId: creator?.id ?? null,
      accessGrants: {
        create: toAccessGrantRows(
          mapEventVisibilityToGrants(EventVisibility.PUBLIC, []),
        ),
      },
    },
  });
};

interface CreateAppEventOptions {
  readonly name: string;
  /** The creator is the owner, who manages the event */
  readonly createdById: string;
  readonly startTime: Date;
  readonly endTime: Date;
  readonly description?: string;
  readonly lineupEnabled?: boolean;
  readonly visibility?: EventVisibility;
  readonly visibilityRoleIds?: readonly Role["id"][];
  readonly managerCitizenIds?: readonly Citizen["id"][];
  readonly managerRoleIds?: readonly Role["id"][];
}

/**
 * An app-created event as the createEvent action writes it: the owner, the
 * grants of the visibility and the managers, and the manager-only briefing
 * root page. The old columns stay for the previous release.
 */
export const createAppEvent = (
  prisma: PrismaClient,
  {
    name,
    createdById,
    startTime,
    endTime,
    description,
    lineupEnabled,
    visibility = EventVisibility.PUBLIC,
    visibilityRoleIds = [],
    managerCitizenIds = [],
    managerRoleIds = [],
  }: CreateAppEventOptions,
) =>
  prisma.event.create({
    data: {
      source: EventSource.APP,
      name,
      description,
      startTime,
      endTime,
      lineupEnabled,
      visibility,
      createdById,
      ownerId: createdById,
      visibilityRoles: {
        create: visibilityRoleIds.map((roleId) => ({ roleId })),
      },
      managers: {
        connect: managerCitizenIds.map((citizenId) => ({ id: citizenId })),
      },
      accessGrants: {
        create: toAccessGrantRows(
          mergeAccessGrants([
            ...mapEventVisibilityToGrants(visibility, visibilityRoleIds),
            ...managerGrants({
              citizenIds: managerCitizenIds,
              roleIds: managerRoleIds,
            }),
          ]),
        ),
      },
      wikiPages: { create: buildBriefingRootPageSeed(createdById) },
    },
    include: { wikiPages: true },
  });

interface BriefingPageAudiences {
  readonly view?: BriefingAudienceKind;
  readonly edit?: BriefingAudienceKind;
  /** The position of the audience "position", of viewing and of editing */
  readonly positionId?: string;
}

/**
 * The settings and the grants of a briefing page for its audiences, like the
 * briefing dialog saves them
 */
const toBriefingPageAccessData = ({
  view = BriefingAudienceKind.Inherit,
  edit = BriefingAudienceKind.Inherit,
  positionId,
}: BriefingPageAudiences) => {
  const audienceOf = (kind: BriefingAudienceKind) => ({
    kind,
    positionId:
      kind === BriefingAudienceKind.Position ? (positionId ?? null) : null,
  });
  const { visibility, editability, grants } = toBriefingPageAccessFields(
    audienceOf(view),
    audienceOf(edit),
  );

  return { visibility, editability, grants: toAccessGrantRows(grants) };
};

interface CreateEventBriefingPageOptions extends BriefingPageAudiences {
  readonly eventId: string;
  /** Briefing pages always hang below the root page */
  readonly parentId: string;
  readonly title: string;
}

export const createEventBriefingPage = (
  prisma: PrismaClient,
  { eventId, parentId, title, ...audiences }: CreateEventBriefingPageOptions,
) => {
  const { visibility, editability, grants } =
    toBriefingPageAccessData(audiences);

  return prisma.wikiPage.create({
    data: {
      namespace: WikiPageNamespace.EVENT,
      eventId,
      parentId,
      title,
      slug: title
        .toLowerCase()
        .replaceAll(/[^a-z0-9]+/g, "-")
        .replaceAll(/^-|-$/g, ""),
      visibility,
      editability,
      accessGrants: { create: grants },
    },
  });
};

/** Replaces the audiences of a briefing page, for example of the root page */
export const updateBriefingPageAudiences = (
  prisma: PrismaClient,
  pageId: string,
  audiences: BriefingPageAudiences,
) => {
  const { visibility, editability, grants } =
    toBriefingPageAccessData(audiences);

  return prisma.wikiPage.update({
    where: { id: pageId },
    data: {
      visibility,
      editability,
      accessGrants: { deleteMany: {}, create: grants },
    },
  });
};

interface CreateParticipantOptions {
  readonly eventId: string;
  readonly citizen: TestCitizen;
  /**
   * APP mirrors an in-app sign-up (identified by the citizen id), DISCORD an
   * RSVP mirrored from Discord (identified by the Discord user id, with the
   * citizen id filled in once the Discord account is known).
   */
  readonly source?: EventSource;
  readonly comment?: string;
  /**
   * Cancels the participation the way the app does: the row stays as
   * history, and the unique rule for active sign-ups ignores it.
   */
  readonly cancelled?: boolean;
  readonly cancelledById?: string;
  /**
   * Set to false for a Discord RSVP whose Discord account the app has not
   * matched to a citizen yet — such a row carries the Discord id alone.
   */
  readonly citizenResolved?: boolean;
}

export const createParticipant = (
  prisma: PrismaClient,
  {
    eventId,
    citizen,
    source = EventSource.DISCORD,
    comment,
    cancelled = false,
    cancelledById,
    citizenResolved = true,
  }: CreateParticipantOptions,
) => {
  const isDiscord = source === EventSource.DISCORD;
  const citizenId = citizenResolved ? citizen.entity.id : null;
  const discordUserId = isDiscord ? citizen.entity.discordId : null;

  return prisma.eventParticipant.create({
    data: {
      eventId,
      source,
      citizenId,
      discordUserId,
      comment,
      ...(cancelled
        ? {
            cancelledAt: new Date(),
            cancelledById: cancelledById ?? citizen.entity.id,
          }
        : {}),
    },
  });
};

interface CreateProfitDistributionCycleOptions {
  readonly title: string;
  readonly createdById: string;
  /**
   * The cycle stays in its collection phase until something sets the actual
   * end.
   */
  readonly collectionEndsAt?: Date;
}

export const createProfitDistributionCycle = (
  prisma: PrismaClient,
  {
    title,
    createdById,
    collectionEndsAt = new Date(Date.now() + 2 * ONE_DAY_MS),
  }: CreateProfitDistributionCycleOptions,
) =>
  prisma.profitDistributionCycle.create({
    data: { title, collectionEndsAt, createdById },
  });

interface CreateUploadOptions {
  readonly fileName: string;
  readonly mimeType: string;
  readonly size?: number;
  /**
   * Links the upload to that wiki page, as an image or an attachment by its
   * mime type like the assign route. The content of the page must use it
   * too: the next store of the page removes a link that the content does
   * not use.
   */
  readonly wikiPageId?: string;
}

/**
 * A row without an object in the bucket. `Upload.fileName` is stored
 * URI-encoded, so seeded rows have to encode like the upload endpoints do.
 */
export const createUpload = (
  prisma: PrismaClient,
  author: Pick<Citizen, "id">,
  { fileName, mimeType, size = 1024, wikiPageId }: CreateUploadOptions,
) =>
  prisma.upload.create({
    data: {
      fileName: encodeURIComponent(fileName),
      mimeType,
      size,
      createdById: author.id,
      ...(wikiPageId
        ? {
            wikiPageLinks: {
              create: {
                pageId: wikiPageId,
                kind: mimeType.startsWith("image/")
                  ? WikiPageUploadKind.IMAGE
                  : WikiPageUploadKind.ATTACHMENT,
              },
            },
          }
        : {}),
    },
  });

interface CreateVariantOptions {
  readonly manufacturerName: string;
  readonly seriesName: string;
  readonly variantName: string;
  readonly status?: VariantStatus;
}

export const createVariant = async (
  prisma: PrismaClient,
  { manufacturerName, seriesName, variantName, status }: CreateVariantOptions,
) => {
  const manufacturer = await prisma.manufacturer.create({
    data: { name: manufacturerName },
  });
  const series = await prisma.series.create({
    data: { name: seriesName, manufacturerId: manufacturer.id },
  });
  const variant = await prisma.variant.create({
    data: { name: variantName, seriesId: series.id, status },
  });

  return { manufacturer, series, variant };
};

/**
 * The id the app considers "the" organization, see
 * packages/domain/src/ORG_ID.ts. The org fleet only counts ships of its
 * active members.
 */
const ORG_ID = "cm4wm57sw0001opxo2c8oq0o0";

export const addCitizenToOrganization = async (
  prisma: PrismaClient,
  citizen: TestCitizen,
) => {
  await prisma.organization.upsert({
    where: { id: ORG_ID },
    create: {
      id: ORG_ID,
      name: "Playwright Org",
      spectrumId: "PLAYWRIGHTORG",
      createdById: citizen.entity.id,
    },
    update: {},
  });

  await prisma.activeOrganizationMembership.create({
    data: {
      organizationId: ORG_ID,
      citizenId: citizen.entity.id,
      type: OrganizationMembershipType.MAIN,
      visibility: OrganizationMembershipVisibility.PUBLIC,
    },
  });
};

const CUID2_LENGTH = 24;
const LETTERS = "abcdefghijklmnopqrstuvwxyz";
const ALPHANUMERICS = `${LETTERS}0123456789`;

/**
 * Career node ids have to pass the `idSchema` check of the `updateFlow` use
 * case — a seeded flow whose ids look different could never be saved again.
 */
const cuid2Like = () =>
  Array.from(randomBytes(CUID2_LENGTH), (byte, index) =>
    index === 0
      ? LETTERS[byte % LETTERS.length]
      : ALPHANUMERICS[byte % ALPHANUMERICS.length],
  ).join("");

interface CreateFlowOptions {
  readonly name: string;
  readonly slug: string;
  readonly position?: number;
  readonly roleAccess?: readonly {
    readonly roleId: string;
    readonly type: FlowRoleAccessType;
  }[];
  readonly markdownNodes?: readonly string[];
}

export const createFlow = async (
  prisma: PrismaClient,
  {
    name,
    slug,
    position = 0,
    roleAccess = [],
    markdownNodes = [],
  }: CreateFlowOptions,
) => {
  const flow = await prisma.flow.create({
    data: {
      name,
      slug,
      position,
      roleAccess: {
        create: roleAccess.map(({ roleId, type }) => ({ roleId, type })),
      },
    },
  });

  if (markdownNodes.length === 0) return flow;

  const nodeIds = markdownNodes.map(() => cuid2Like());

  await prisma.flowNode.createMany({
    data: markdownNodes.map((markdown, index) => ({
      id: nodeIds[index]!,
      flowId: flow.id,
      type: FlowNodeType.MARKDOWN,
      positionX: 0,
      positionY: index * 200,
      width: 300,
      height: 120,
      markdown,
      markdownPosition: FlowNodeMarkdownPosition.CENTER,
      // The update action's schema rejects nulls here, so a saved-again
      // flow needs real values
      backgroundColor: "#000000",
      backgroundTransparency: 0.5,
    })),
  });

  await prisma.flowEdge.createMany({
    data: nodeIds.slice(1).map((targetId, index) => ({
      id: cuid2Like(),
      sourceId: nodeIds[index]!,
      sourceHandle: "bottom",
      targetId,
      targetHandle: "top",
    })),
  });

  return flow;
};

interface CreateEventTemplateOptions {
  readonly name: string;
  /** Citizen id of the owner — every permission but `event;manage` keys off this */
  readonly ownedById: string;
  readonly description?: string;
  readonly visibility?: EventVisibility;
  readonly visibilityRoleIds?: readonly Role["id"][];
  readonly roleAccess?: readonly {
    readonly roleId: Role["id"];
    readonly type: EventTemplateAccessType;
  }[];
  /** The roles that manage the template (a Manage grant, not in `roleAccess`) */
  readonly managerRoleIds?: readonly Role["id"][];
  readonly deletedAt?: Date;
  readonly positionNames?: readonly string[];
  readonly briefingPageTitles?: readonly string[];
  readonly discordPublishTarget?: EventDiscordPublishTarget;
  readonly discordPublishChannelId?: string;
  readonly discordPublishLocation?: string;
}

/**
 * An event template as the createEventTemplate action writes it, including
 * the manager-scoped briefing root page it seeds.
 */
export const createEventTemplate = async (
  prisma: PrismaClient,
  {
    name,
    ownedById,
    description,
    visibility = EventVisibility.PUBLIC,
    visibilityRoleIds = [],
    roleAccess = [],
    managerRoleIds = [],
    deletedAt,
    positionNames = [],
    briefingPageTitles = [],
    discordPublishTarget,
    discordPublishChannelId,
    discordPublishLocation,
  }: CreateEventTemplateOptions,
) => {
  const template = await prisma.eventTemplate.create({
    data: {
      name,
      description,
      visibility,
      deletedAt,
      discordPublishTarget,
      discordPublishChannelId,
      discordPublishLocation,
      createdById: ownedById,
      updatedById: ownedById,
      ownedById,
      ownerId: ownedById,
      visibilityRoles: {
        create: visibilityRoleIds.map((roleId) => ({ roleId })),
      },
      roleAccess: {
        create: roleAccess.map(({ roleId, type }) => ({ roleId, type })),
      },
      accessGrants: {
        create: toAccessGrantRows(
          mergeAccessGrants([
            ...mapEventTemplateRoleAccessToGrants(roleAccess),
            ...managerGrants({ roleIds: managerRoleIds }),
          ]),
        ),
      },
      wikiPages: { create: buildBriefingRootPageSeed(ownedById) },
    },
    include: { wikiPages: true },
  });

  const positions = [];
  for (const [index, positionName] of positionNames.entries()) {
    positions.push(
      await prisma.eventPosition.create({
        data: { templateId: template.id, name: positionName, order: index },
      }),
    );
  }

  const rootPage = template.wikiPages[0]!;
  const briefingPages = [];
  for (const [index, title] of briefingPageTitles.entries()) {
    briefingPages.push(
      await prisma.wikiPage.create({
        data: {
          namespace: WikiPageNamespace.EVENT,
          templateId: template.id,
          parentId: rootPage.id,
          title,
          slug: title.toLowerCase().replaceAll(/[^a-z0-9]+/g, "-"),
          sortOrder: index,
          eventReadScope: WikiPageEventScope.INHERIT,
          eventEditScope: WikiPageEventScope.INHERIT,
          createdById: ownedById,
        },
      }),
    );
  }

  return { template, rootPage, positions, briefingPages };
};

interface CreateLogAnalyzerEntryOptions {
  readonly type: LogAnalyzerEntryType;
  readonly rawLine: string;
  readonly eventAt: Date;
  readonly createdById: string;
  readonly lineNumber?: number;
  /** From the header of the log file. Without it: unknown, like an old entry. */
  readonly gameEnvironment?: string;
  readonly gameBuild?: string;
}

/** An entry as the relay stores it: the line with the IP marker, and its hash */
export const createLogAnalyzerEntry = async (
  prisma: PrismaClient,
  {
    type,
    rawLine,
    eventAt,
    createdById,
    lineNumber,
    gameEnvironment,
    gameBuild,
  }: CreateLogAnalyzerEntryOptions,
) => {
  const preparedLine = await prepareLogEntryLine(type, rawLine);

  return prisma.logAnalyzerEntry.create({
    data: {
      type,
      rawLine: preparedLine.rawLine,
      eventAt,
      lineNumber,
      gameEnvironment,
      gameBuild,
      hash: preparedLine.hash,
      createdById,
    },
  });
};

interface CreateShareGrantOptions {
  /** Citizen id of the owner of the entries */
  readonly ownerId: string;
  /** Citizen id of the grantee */
  readonly granteeCitizenId: string;
  /**
   * A live grant shows only the entries from its start inside the live
   * window (decision 8 of the concept)
   */
  readonly startsAt: Date;
  /** Null: no end. Always null for a history grant. */
  readonly endsAt?: Date | null;
  readonly capabilityIds?: readonly CapabilityId[];
  /** `read` for a live grant, `read_history` for a history grant */
  readonly operation?: GrantOperation;
}

/**
 * A grant of the Remote Control Program, as the sharing popover makes it: a
 * citizen reads the data of the owner, by default a live grant of the log
 * entries
 */
export const createShareGrant = (
  prisma: PrismaClient,
  {
    ownerId,
    granteeCitizenId,
    startsAt,
    endsAt = null,
    capabilityIds = [CapabilityId.LogEntries],
    operation = GrantOperation.Read,
  }: CreateShareGrantOptions,
) =>
  prisma.shareGrant.create({
    data: {
      ownerId,
      granteeKind: GranteeKind.citizen,
      granteeCitizenId,
      capabilityIds: [...capabilityIds],
      operations: [operation],
      startsAt,
      endsAt,
    },
  });

/** The version of the mapping of the gRPC frames of the game version 4.10 */
const GRPC_FRAME_MAPPING_VERSION = findGrpcFrameMapping("4.10")!.version;

interface WalletBalanceRow {
  readonly observedAt: Date;
  /** In aUEC */
  readonly balance: number;
  /** Null: unknown, like a value of a connector without it */
  readonly gameEnvironment: string | null;
}

/**
 * The history of `wallet_balance`, as the relay stores the uploads of the
 * desktop companion, which the tests do not run
 */
export const createWalletBalanceRows = (
  prisma: PrismaClient,
  ownerId: string,
  rows: readonly WalletBalanceRow[],
) =>
  prisma.remoteControlProgramWalletBalanceHistory.createMany({
    data: rows.map(({ observedAt, balance, gameEnvironment }) => ({
      ownerId,
      runtimeId: randomUUID(),
      connectorId: ConnectorId.Grpc,
      connectorVersion: CONNECTOR_CATALOG[ConnectorId.Grpc].version,
      capabilityVersion: WALLET_BALANCE_CAPABILITY.version,
      mappingVersion: GRPC_FRAME_MAPPING_VERSION,
      gameEnvironment,
      gameBuild: null,
      observedAt,
      receivedAt: observedAt,
      balance: BigInt(balance),
    })),
  });

export {
  AccessLevel,
  BriefingAudienceKind,
  EventSource,
  EventTemplateAccessType,
  EventVisibility,
  FlowRoleAccessType,
  WikiPageEditability,
  WikiPageEventScope,
  WikiPageSidebarMode,
  WikiPageVisibility,
};
