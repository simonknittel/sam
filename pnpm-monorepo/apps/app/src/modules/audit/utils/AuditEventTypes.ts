export {
  AuditEventType,
  type AuditEventDataByType,
} from "@sam-monorepo/domain";
import { formatUserAgent } from "@/modules/common/utils/formatUserAgent";
import { EventPositionRoleMatch } from "@sam-monorepo/database/browser";
import {
  AccessGranteeKind,
  AccessItemKind,
  AccessLevel,
  ActionRequesterKind,
  ActionResult,
  APP_NAMES,
  AppId,
  AuditEventType,
  CapabilityId,
  FavoriteSubject,
  GAME_ACTIONS,
  GranteeKind,
  GrantOperation,
  isAppId,
  ReadMarkerSubject,
  SettingScope,
  WebPushPruneReason,
  type AuditAccessGrant,
  type AuditEventDataByType,
  type AuditExternalApp,
} from "@sam-monorepo/domain";

/**
 * The groups of the types that belong to no app, by their name. The filter
 * shows a group of the same name as an app (Benachrichtigungen) together
 * with the app.
 */
export enum SystemLogArea {
  Notifications = "Benachrichtigungen",
  Other = "Sonstiges",
  RemoteControlProgram = "Remote Control Program",
  Search = "Suche",
  Settings = "Einstellungen",
}

/** The group of a type in the filter of the system log */
export type SystemLogGroup = AppId | SystemLogArea;

export const getSystemLogGroupLabel = (group: SystemLogGroup) =>
  isAppId(group) ? APP_NAMES[group] : group;

const formatDiscordTwoFactorStatus = (enabled: boolean | null) => {
  if (enabled === null) return "unknown";

  return enabled ? "enabled" : "disabled";
};

const formatPrunedWebPushSubscription = (
  subscription: AuditEventDataByType[AuditEventType.WEB_PUSH_SUBSCRIPTIONS_PRUNED_V2]["subscriptions"][number],
) => {
  const details = [
    formatUserAgent(subscription.userAgent) ??
      subscription.userAgent ??
      "unknown user agent",
  ];
  if (subscription.statusCode !== null)
    details.push(`HTTP ${subscription.statusCode}`);

  return `${subscription.subscriptionId} of citizen ${subscription.citizenId} (${details.join(", ")})`;
};

interface ShareGrantGrantee {
  readonly granteeKind: GranteeKind;
  readonly granteeCitizenId: string | null;
  readonly granteeRoleIds: readonly (string | null)[];
  /** Only since `REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V3` */
  readonly granteeEventId?: string | null;
  /** Only since `REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V5` */
  readonly excludedCitizenIds?: readonly string[];
}

const formatShareGrantGranteeKind = ({
  granteeKind,
  granteeCitizenId,
  granteeRoleIds,
  granteeEventId,
}: ShareGrantGrantee) => {
  switch (granteeKind) {
    case GranteeKind.citizen:
      return `citizen ${granteeCitizenId}`;

    case GranteeKind.role:
      return `role ${granteeRoleIds.join(", ")}`;

    case GranteeKind.everyone:
      return "everyone";

    case GranteeKind.event_participants:
      return `participants of event ${granteeEventId}`;

    default:
      throw new Error(`Unknown grantee kind: ${granteeKind satisfies never}`);
  }
};

const formatShareGrantGrantee = (grantee: ShareGrantGrantee) => {
  const { excludedCitizenIds = [] } = grantee;
  const exceptions =
    excludedCitizenIds.length > 0
      ? ` except citizen ${excludedCitizenIds.join(", ")}`
      : "";

  return `${formatShareGrantGranteeKind(grantee)}${exceptions}`;
};

/** The kind of a grant (see "Remote access layer" of `docs/architecture/remote-control-program/README.md`) */
const formatShareGrantOperation = (operation: GrantOperation) => {
  switch (operation) {
    case GrantOperation.Read:
      return "live grant";

    case GrantOperation.ReadHistory:
      return "history grant";

    case GrantOperation.Request:
      return "action grant";

    default:
      throw new Error(`Unknown grant operation: ${operation satisfies never}`);
  }
};

const formatShareGrantOperations = (operations: readonly GrantOperation[]) =>
  operations.map(formatShareGrantOperation).join(", ");

/** Only a grant for actions names actions (decision 67) */
const formatShareGrantActionCount = (actionNames: readonly string[]) =>
  actionNames.length > 0
    ? `, ${actionNames.length} of ${GAME_ACTIONS.length} actions`
    : "";

const formatSettingOwner = ({
  citizenId,
  oauthGrantId,
  oauthClientId,
}: AuditEventDataByType[AuditEventType.SETTING_UPDATED]) => {
  if (citizenId) return ` of citizen ${citizenId}`;
  if (oauthGrantId)
    return ` of OAuth grant ${oauthGrantId} (client ${oauthClientId})`;

  return "";
};

interface GamePatchFields {
  readonly version: string;
  readonly name: string | null;
  readonly isWipe: boolean;
}

const formatGamePatch = ({ version, name, isWipe }: GamePatchFields) =>
  `${version}${name ? ` "${name}"` : ""}${isWipe ? " (wipe)" : ""}`;

const formatAccessGrant = ({
  granteeKind,
  citizenId,
  roleId,
  positionId,
  level,
}: AuditAccessGrant) => {
  const granteeId = citizenId ?? roleId ?? positionId;
  return `${granteeKind}${granteeId ? ` ${granteeId}` : ""}: ${level}`;
};

const formatAccessGrants = (grants: readonly AuditAccessGrant[]) =>
  grants.map(formatAccessGrant).join(", ") || "no grants";

const EXTERNAL_APP_EXAMPLE: AuditExternalApp = {
  name: "SC Payslip",
  slug: "payslip",
  description: null,
  icon: "invoice",
  tags: ["economics"],
  isFeatured: false,
  isPublished: true,
  imageId: null,
  iframe: null,
};

const formatChangedExternalAppFields = (
  previousExternalApp: AuditExternalApp,
  newExternalApp: AuditExternalApp,
) =>
  (Object.keys(newExternalApp) as (keyof AuditExternalApp)[])
    .filter(
      (field) =>
        JSON.stringify(previousExternalApp[field]) !==
        JSON.stringify(newExternalApp[field]),
    )
    .join(", ");

const toReadMessage = (subject: string, data: { arguments: object }) =>
  `${subject}: ${JSON.stringify(data.arguments)}`;

interface AuditEventDefinition<Type extends AuditEventType> {
  type: Type;
  app: SystemLogGroup;
  data: AuditEventDataByType[Type];
  message: (data: AuditEventDataByType[Type]) => string;
}

export const AuditEventDefinitions: {
  [Key in AuditEventType]: AuditEventDefinition<Key>;
} = {
  [AuditEventType.USER_LOGIN]: {
    type: AuditEventType.USER_LOGIN,
    app: AppId.Account,
    data: {
      userId: "string",
    },
    message: (data) => `User ${data.userId} logged in`,
  },

  [AuditEventType.USER_LOGIN_V2]: {
    type: AuditEventType.USER_LOGIN_V2,
    app: AppId.Account,
    data: {
      userId: "string",
      userEmail: "string",
      userName: "string",
    },
    message: (data) =>
      `User ${data.userName ?? data.userId} (${data.userEmail ?? "unknown email"}) logged in`,
  },

  [AuditEventType.USER_LOGIN_V3]: {
    type: AuditEventType.USER_LOGIN_V3,
    app: AppId.Account,
    data: {
      userId: "string",
      userEmail: "string",
      userName: "string",
      discordTwoFactorEnabled: true,
    },
    message: (data) =>
      `User ${data.userName ?? data.userId} (${data.userEmail ?? "unknown email"}) logged in (Discord two-factor authentication: ${formatDiscordTwoFactorStatus(data.discordTwoFactorEnabled)})`,
  },

  [AuditEventType.USER_LOGOUT]: {
    type: AuditEventType.USER_LOGOUT,
    app: AppId.Account,
    data: {
      sessionId: "string",
      userId: "string",
    },
    message: (data) => `User ${data.userId} logged out`,
  },

  [AuditEventType.USER_SESSION_DELETED]: {
    type: AuditEventType.USER_SESSION_DELETED,
    app: AppId.Account,
    data: {
      sessionId: "string",
      userId: "string",
    },
    message: (data) =>
      `User ${data.userId} deleted their session ${data.sessionId}`,
  },

  [AuditEventType.EXPIRED_AUTHENTICATION_RECORDS_PURGED]: {
    type: AuditEventType.EXPIRED_AUTHENTICATION_RECORDS_PURGED,
    app: AppId.Account,
    data: {
      sessionCount: 0,
      verificationTokenCount: 0,
      emailConfirmationTokenCount: 0,
    },
    message: (data) =>
      `Deleted ${data.sessionCount} expired session(s), ${data.verificationTokenCount} expired verification token(s) and ${data.emailConfirmationTokenCount} expired email confirmation token(s)`,
  },

  [AuditEventType.USER_FIRST_VISIT_OF_THE_DAY]: {
    type: AuditEventType.USER_FIRST_VISIT_OF_THE_DAY,
    app: AppId.Account,
    data: {
      userId: "string",
    },
    message: (data) => `User ${data.userId} - first visit of the day`,
  },

  [AuditEventType.USER_FIRST_VISIT_OF_THE_DAY_V2]: {
    type: AuditEventType.USER_FIRST_VISIT_OF_THE_DAY_V2,
    app: AppId.Account,
    data: {
      userId: "string",
      userEmail: "string",
      userName: "string",
    },
    message: (data) =>
      `First visit of the day by user ${data.userName} (${data.userId}, ${data.userEmail})`,
  },

  [AuditEventType.SHIP_CREATED]: {
    type: AuditEventType.SHIP_CREATED,
    app: AppId.Fleet,
    data: {
      shipId: "string",
      ownerId: "string",
      variantId: "string",
    },
    message: (data) =>
      `Ship created (owner: ${data.ownerId}, variant: ${data.variantId})`,
  },

  [AuditEventType.SHIP_UPDATED]: {
    type: AuditEventType.SHIP_UPDATED,
    app: AppId.Fleet,
    data: {
      shipId: "string",
      ownerId: "string",
      previousName: "string",
      newName: "string",
    },
    message: (data) =>
      `Ship updated: "${data.previousName}" → "${data.newName}"`,
  },

  [AuditEventType.SHIP_DELETED]: {
    type: AuditEventType.SHIP_DELETED,
    app: AppId.Fleet,
    data: {
      shipId: "string",
      ownerId: "string",
      name: "string",
      variantId: "string",
    },
    message: (data) => `Ship deleted: "${data.name}" (owner: ${data.ownerId})`,
  },

  [AuditEventType.SHIP_CREATED_V2]: {
    type: AuditEventType.SHIP_CREATED_V2,
    app: AppId.Fleet,
    data: {
      shipId: "string",
      ownerId: "string",
      variantId: "string",
    },
    message: (data) =>
      `Ship created (owner citizen: ${data.ownerId}, variant: ${data.variantId})`,
  },

  [AuditEventType.SHIP_UPDATED_V2]: {
    type: AuditEventType.SHIP_UPDATED_V2,
    app: AppId.Fleet,
    data: {
      shipId: "string",
      ownerId: "string",
      previousName: "string",
      newName: "string",
    },
    message: (data) =>
      `Ship updated: "${data.previousName}" → "${data.newName}"`,
  },

  [AuditEventType.SHIP_DELETED_V2]: {
    type: AuditEventType.SHIP_DELETED_V2,
    app: AppId.Fleet,
    data: {
      shipId: "string",
      ownerId: "string",
      name: "string",
      variantId: "string",
    },
    message: (data) =>
      `Ship deleted: "${data.name}" (owner citizen: ${data.ownerId})`,
  },

  [AuditEventType.SHIP_CREATED_V3]: {
    type: AuditEventType.SHIP_CREATED_V3,
    app: AppId.Fleet,
    data: {
      shipId: "string",
      ownerId: "string",
      variantId: "string",
      acquisitionSource: "STORE",
      note: "string",
    },
    message: (data) =>
      `Ship created (owner citizen: ${data.ownerId}, variant: ${data.variantId}, acquisition source: ${data.acquisitionSource})`,
  },

  [AuditEventType.SHIP_UPDATED_V3]: {
    type: AuditEventType.SHIP_UPDATED_V3,
    app: AppId.Fleet,
    data: {
      shipId: "string",
      ownerId: "string",
      previousName: "string",
      newName: "string",
      previousAcquisitionSource: "STORE",
      newAcquisitionSource: "IN_GAME",
      previousNote: "string",
      newNote: "string",
    },
    message: (data) =>
      `Ship updated: "${data.previousName}" → "${data.newName}" (acquisition source: ${data.previousAcquisitionSource ?? "none"} → ${data.newAcquisitionSource ?? "none"})`,
  },

  [AuditEventType.VARIANT_CREATED]: {
    type: AuditEventType.VARIANT_CREATED,
    app: AppId.Fleet,
    data: {
      variantId: "string",
      seriesId: "string",
      name: "string",
      status: "FLIGHT_READY",
    },
    message: (data) =>
      `Variant created: "${data.name}" (series: ${data.seriesId})`,
  },

  [AuditEventType.VARIANT_CREATED_V2]: {
    type: AuditEventType.VARIANT_CREATED_V2,
    app: AppId.Fleet,
    data: {
      variantId: "string",
      seriesId: "string",
      name: "string",
      status: "FLIGHT_READY",
      links: [
        {
          serviceName: "SPVIEWER",
          url: "https://example.com",
        },
      ],
    },
    message: (data) =>
      `Variant created: "${data.name}" (series: ${data.seriesId}, links: ${data.links.length})`,
  },

  [AuditEventType.VARIANT_CREATED_V3]: {
    type: AuditEventType.VARIANT_CREATED_V3,
    app: AppId.Fleet,
    data: {
      variantId: "string",
      seriesId: "string",
      name: "string",
      status: "FLIGHT_READY",
      links: [
        {
          serviceName: "SPVIEWER",
          url: "https://example.com",
        },
      ],
      wikiPageId: "string",
    },
    message: (data) =>
      `Variant created: "${data.name}" (series: ${data.seriesId}, links: ${data.links.length}, wiki page: ${data.wikiPageId ?? "none"})`,
  },

  [AuditEventType.VARIANT_CREATED_V4]: {
    type: AuditEventType.VARIANT_CREATED_V4,
    app: AppId.Fleet,
    data: {
      variantId: "string",
      seriesId: "string",
      name: "string",
      status: "FLIGHT_READY",
      links: [
        {
          serviceName: "SPVIEWER",
          url: "https://example.com",
        },
      ],
      wikiPageId: "string",
      storePriceUsdCents: 0,
      inGamePriceAuec: 0,
    },
    message: (data) =>
      `Variant created: "${data.name}" (series: ${data.seriesId}, links: ${data.links.length}, wiki page: ${data.wikiPageId ?? "none"}, store price: ${data.storePriceUsdCents ?? "none"} USD cents, in-game price: ${data.inGamePriceAuec ?? "none"} aUEC)`,
  },

  [AuditEventType.VARIANT_UPDATED]: {
    type: AuditEventType.VARIANT_UPDATED,
    app: AppId.Fleet,
    data: {
      variantId: "string",
      seriesId: "string",
      previousName: "string",
      newName: "string",
      previousStatus: "FLIGHT_READY",
      newStatus: "NOT_FLIGHT_READY",
    },
    message: (data) =>
      `Variant updated: "${data.previousName}" → "${data.newName}"`,
  },

  [AuditEventType.VARIANT_UPDATED_V2]: {
    type: AuditEventType.VARIANT_UPDATED_V2,
    app: AppId.Fleet,
    data: {
      variantId: "string",
      seriesId: "string",
      previousName: "string",
      newName: "string",
      previousStatus: "FLIGHT_READY",
      newStatus: "NOT_FLIGHT_READY",
      previousLinks: [
        {
          serviceName: "SPVIEWER",
          url: "https://example.com",
        },
      ],
      newLinks: [
        {
          serviceName: "SPVIEWER",
          url: "https://example.com",
        },
      ],
    },
    message: (data) =>
      `Variant updated: "${data.previousName}" → "${data.newName}" (links: ${data.previousLinks.length} → ${data.newLinks.length})`,
  },

  [AuditEventType.VARIANT_UPDATED_V3]: {
    type: AuditEventType.VARIANT_UPDATED_V3,
    app: AppId.Fleet,
    data: {
      variantId: "string",
      seriesId: "string",
      previousName: "string",
      newName: "string",
      previousStatus: "FLIGHT_READY",
      newStatus: "NOT_FLIGHT_READY",
      previousLinks: [
        {
          serviceName: "SPVIEWER",
          url: "https://example.com",
        },
      ],
      newLinks: [
        {
          serviceName: "SPVIEWER",
          url: "https://example.com",
        },
      ],
      previousWikiPageId: "string",
      newWikiPageId: "string",
    },
    message: (data) =>
      `Variant updated: "${data.previousName}" → "${data.newName}" (links: ${data.previousLinks.length} → ${data.newLinks.length}, wiki page: ${data.previousWikiPageId ?? "none"} → ${data.newWikiPageId ?? "none"})`,
  },

  [AuditEventType.VARIANT_UPDATED_V4]: {
    type: AuditEventType.VARIANT_UPDATED_V4,
    app: AppId.Fleet,
    data: {
      variantId: "string",
      seriesId: "string",
      previousName: "string",
      newName: "string",
      previousStatus: "FLIGHT_READY",
      newStatus: "NOT_FLIGHT_READY",
      previousLinks: [
        {
          serviceName: "SPVIEWER",
          url: "https://example.com",
        },
      ],
      newLinks: [
        {
          serviceName: "SPVIEWER",
          url: "https://example.com",
        },
      ],
      previousWikiPageId: "string",
      newWikiPageId: "string",
      previousStorePriceUsdCents: 0,
      newStorePriceUsdCents: 0,
      previousInGamePriceAuec: 0,
      newInGamePriceAuec: 0,
    },
    message: (data) =>
      `Variant updated: "${data.previousName}" → "${data.newName}" (links: ${data.previousLinks.length} → ${data.newLinks.length}, wiki page: ${data.previousWikiPageId ?? "none"} → ${data.newWikiPageId ?? "none"}, store price: ${data.previousStorePriceUsdCents ?? "none"} → ${data.newStorePriceUsdCents ?? "none"} USD cents, in-game price: ${data.previousInGamePriceAuec ?? "none"} → ${data.newInGamePriceAuec ?? "none"} aUEC)`,
  },

  [AuditEventType.VARIANT_DELETED]: {
    type: AuditEventType.VARIANT_DELETED,
    app: AppId.Fleet,
    data: {
      variantId: "string",
      seriesId: "string",
      name: "string",
    },
    message: (data) =>
      `Variant deleted: "${data.name}" (series: ${data.seriesId})`,
  },

  [AuditEventType.SERIES_UPDATED]: {
    type: AuditEventType.SERIES_UPDATED,
    app: AppId.Fleet,
    data: {
      seriesId: "string",
      manufacturerId: "string",
      previousName: "string",
      newName: "string",
    },
    message: (data) =>
      `Series updated: "${data.previousName}" → "${data.newName}"`,
  },

  [AuditEventType.SERIES_DELETED]: {
    type: AuditEventType.SERIES_DELETED,
    app: AppId.Fleet,
    data: {
      seriesId: "string",
      manufacturerId: "string",
      name: "string",
    },
    message: (data) =>
      `Series deleted: "${data.name}" (manufacturer: ${data.manufacturerId})`,
  },

  [AuditEventType.MANUFACTURER_UPDATED]: {
    type: AuditEventType.MANUFACTURER_UPDATED,
    app: AppId.Fleet,
    data: {
      manufacturerId: "string",
      previousName: "string",
      newName: "string",
      previousImageId: "string",
      newImageId: "string",
    },
    message: (data) =>
      `Manufacturer updated: "${data.previousName}" → "${data.newName}"`,
  },

  [AuditEventType.MANUFACTURER_DELETED]: {
    type: AuditEventType.MANUFACTURER_DELETED,
    app: AppId.Fleet,
    data: {
      manufacturerId: "string",
      name: "string",
    },
    message: (data) => `Manufacturer deleted: "${data.name}"`,
  },

  [AuditEventType.WEB_PUSH_SUBSCRIBED]: {
    type: AuditEventType.WEB_PUSH_SUBSCRIBED,
    app: SystemLogArea.Notifications,
    data: {
      subscriptionId: "string",
      citizenId: "string",
    },
    message: (data) =>
      `Web push subscription created for citizen ${data.citizenId}`,
  },

  [AuditEventType.WEB_PUSH_UNSUBSCRIBED]: {
    type: AuditEventType.WEB_PUSH_UNSUBSCRIBED,
    app: SystemLogArea.Notifications,
    data: {
      citizenId: "string",
      count: 0,
    },
    message: (data) =>
      `Unsubscribed from web push notifications (${data.count} subscription(s) removed)`,
  },

  [AuditEventType.WEB_PUSH_SUBSCRIPTION_DELETED]: {
    type: AuditEventType.WEB_PUSH_SUBSCRIPTION_DELETED,
    app: SystemLogArea.Notifications,
    data: {
      subscriptionId: "string",
      citizenId: "string",
    },
    message: (data) =>
      `Web push subscription deleted for citizen ${data.citizenId} (${data.subscriptionId})`,
  },

  [AuditEventType.ROLE_CREATED]: {
    type: AuditEventType.ROLE_CREATED,
    app: AppId.Iam,
    data: {
      roleId: "string",
      name: "string",
    },
    message: (data) => `Role created: "${data.name}" (${data.roleId})`,
  },

  [AuditEventType.ROLE_UPDATED]: {
    type: AuditEventType.ROLE_UPDATED,
    app: AppId.Iam,
    data: {
      roleId: "string",
      previousName: "string",
      newName: "string",
      previousMaxAgeDays: 0,
      newMaxAgeDays: 0,
    },
    message: (data) =>
      `Role updated: "${data.previousName}" → "${data.newName}"`,
  },

  [AuditEventType.ROLE_UPDATED_V2]: {
    type: AuditEventType.ROLE_UPDATED_V2,
    app: AppId.Iam,
    data: {
      roleId: "string",
      previousName: "string",
      newName: "string",
      previousMaxAgeDays: 0,
      newMaxAgeDays: 0,
      previousAssignAfterInactiveDays: 0,
      newAssignAfterInactiveDays: 0,
    },
    message: (data) =>
      `Role updated: "${data.previousName}" → "${data.newName}"`,
  },

  [AuditEventType.ROLE_UPDATED_V3]: {
    type: AuditEventType.ROLE_UPDATED_V3,
    app: AppId.Iam,
    data: {
      roleId: "string",
      previousName: "string",
      newName: "string",
      previousMaxAgeDays: 0,
      newMaxAgeDays: 0,
      previousAssignAfterInactiveDays: 0,
      newAssignAfterInactiveDays: 0,
      previousDescription: null,
      newDescription: null,
    },
    message: (data) =>
      `Role updated: "${data.previousName}" → "${data.newName}"`,
  },

  [AuditEventType.ROLE_UPDATED_V4]: {
    type: AuditEventType.ROLE_UPDATED_V4,
    app: AppId.Iam,
    data: {
      roleId: "string",
      previousName: "string",
      newName: "string",
      previousMaxAgeDays: 0,
      newMaxAgeDays: 0,
      previousAssignAfterInactiveDays: 0,
      newAssignAfterInactiveDays: 0,
      previousDescription: null,
      newDescription: null,
      previousMaxLevel: 0,
      newMaxLevel: 0,
    },
    message: (data) =>
      `Role updated: "${data.previousName}" → "${data.newName}"`,
  },

  [AuditEventType.ROLE_DELETED]: {
    type: AuditEventType.ROLE_DELETED,
    app: AppId.Iam,
    data: {
      roleId: "string",
      name: "string",
    },
    message: (data) => `Role deleted: "${data.name}" (${data.roleId})`,
  },

  [AuditEventType.ROLE_PERMISSIONS_UPDATED]: {
    type: AuditEventType.ROLE_PERMISSIONS_UPDATED,
    app: AppId.Iam,
    data: {
      roleId: "string",
    },
    message: (data) => `Permissions updated for role ${data.roleId}`,
  },

  [AuditEventType.ROLE_PERMISSION_TOGGLED]: {
    type: AuditEventType.ROLE_PERMISSION_TOGGLED,
    app: AppId.Iam,
    data: {
      roleId: "string",
      permissionString: "string",
      enabled: true,
    },
    message: (data) =>
      `Permission "${data.permissionString}" ${data.enabled ? "enabled" : "disabled"} for role ${data.roleId}`,
  },

  [AuditEventType.ROLE_INHERITANCE_UPDATED]: {
    type: AuditEventType.ROLE_INHERITANCE_UPDATED,
    app: AppId.Iam,
    data: {
      roleId: "string",
    },
    message: (data) => `Role inheritance updated for role ${data.roleId}`,
  },

  [AuditEventType.ROLE_INHERITANCE_TOGGLED]: {
    type: AuditEventType.ROLE_INHERITANCE_TOGGLED,
    app: AppId.Iam,
    data: {
      roleId: "string",
      inheritedRoleId: "string",
      enabled: true,
    },
    message: (data) =>
      `Inheritance of role ${data.inheritedRoleId} ${data.enabled ? "enabled" : "disabled"} for role ${data.roleId}`,
  },

  [AuditEventType.ROLE_INHERITING_ROLES_UPDATED]: {
    type: AuditEventType.ROLE_INHERITING_ROLES_UPDATED,
    app: AppId.Iam,
    data: {
      roleId: "string",
    },
    message: (data) => `Inheriting roles updated for role ${data.roleId}`,
  },

  [AuditEventType.ROLE_ASSIGNMENTS_UPDATED]: {
    type: AuditEventType.ROLE_ASSIGNMENTS_UPDATED,
    app: AppId.Iam,
    data: {
      citizenId: "string",
      changes: [
        {
          roleId: "string",
          enabled: true,
        },
      ],
    },
    message: (data) => `Role assignments updated for citizen ${data.citizenId}`,
  },

  [AuditEventType.ROLE_ASSIGNMENT_DELETED]: {
    type: AuditEventType.ROLE_ASSIGNMENT_DELETED,
    app: AppId.Iam,
    data: {
      citizenId: "string",
      roleId: "string",
    },
    message: (data) =>
      `Role assignment deleted for citizen ${data.citizenId} (role: ${data.roleId})`,
  },

  [AuditEventType.ROLE_ASSIGNMENT_LEVEL_INCREASED]: {
    type: AuditEventType.ROLE_ASSIGNMENT_LEVEL_INCREASED,
    app: AppId.Iam,
    data: {
      citizenId: "string",
      roleId: "string",
    },
    message: (data) =>
      `Role assignment level increased for citizen ${data.citizenId} (role: ${data.roleId})`,
  },

  [AuditEventType.ROLE_ASSIGNMENT_LEVEL_DECREASED]: {
    type: AuditEventType.ROLE_ASSIGNMENT_LEVEL_DECREASED,
    app: AppId.Iam,
    data: {
      citizenId: "string",
      roleId: "string",
    },
    message: (data) =>
      `Role assignment level decreased for citizen ${data.citizenId} (role: ${data.roleId})`,
  },

  [AuditEventType.ROLE_AUTO_ASSIGNED]: {
    type: AuditEventType.ROLE_AUTO_ASSIGNED,
    app: AppId.Iam,
    data: {
      citizenId: "string",
      citizenHandle: "string",
      roleId: "string",
      roleName: "string",
    },
    message: (data) =>
      `Role "${data.roleName}" (${data.roleId}) auto-assigned to "${data.citizenHandle}" (${data.citizenId})`,
  },

  [AuditEventType.ROLE_AUTO_REMOVED]: {
    type: AuditEventType.ROLE_AUTO_REMOVED,
    app: AppId.Iam,
    data: {
      citizenId: "string",
      citizenHandle: "string",
      roleId: "string",
      roleName: "string",
    },
    message: (data) =>
      `Role "${data.roleName}" (${data.roleId}) auto-removed from "${data.citizenHandle}" (${data.citizenId})`,
  },

  [AuditEventType.SILC_TRANSACTION_CREATED]: {
    type: AuditEventType.SILC_TRANSACTION_CREATED,
    app: AppId.Silc,
    data: {
      transactionIds: ["string"],
      receiverIds: ["string"],
      value: 0,
      description: "string",
    },
    message: (data) => `SILC transaction created: ${data.value} SILC`,
  },

  [AuditEventType.SILC_TRANSACTION_UPDATED]: {
    type: AuditEventType.SILC_TRANSACTION_UPDATED,
    app: AppId.Silc,
    data: {
      transactionId: "string",
      previousValue: 0,
      newValue: 0,
      previousDescription: "string",
      newDescription: "string",
      receiverId: "string",
    },
    message: (data) =>
      `SILC transaction updated: ${data.previousValue} → ${data.newValue} SILC`,
  },

  [AuditEventType.SILC_TRANSACTION_DELETED]: {
    type: AuditEventType.SILC_TRANSACTION_DELETED,
    app: AppId.Silc,
    data: {
      transactionId: "string",
      receiverId: "string",
      value: 0,
      description: "string",
    },
    message: (data) => `SILC transaction deleted (${data.transactionId})`,
  },

  [AuditEventType.SALARY_CONFIG_UPDATED]: {
    type: AuditEventType.SALARY_CONFIG_UPDATED,
    app: AppId.Silc,
    data: {
      roleIds: ["string"],
    },
    message: () => `Salary config updated`,
  },

  [AuditEventType.PENALTY_ENTRY_CREATED]: {
    type: AuditEventType.PENALTY_ENTRY_CREATED,
    app: AppId.PenaltyPoints,
    data: {
      penaltyEntryId: "string",
      citizenId: "string",
      points: 0,
      reason: "string",
      expiresAt: new Date(),
    },
    message: (data) =>
      `Penalty entry created for citizen ${data.citizenId} (${data.points} points)`,
  },

  [AuditEventType.PENALTY_ENTRY_DELETED]: {
    type: AuditEventType.PENALTY_ENTRY_DELETED,
    app: AppId.PenaltyPoints,
    data: {
      penaltyEntryId: "string",
      citizenId: "string",
      points: 0,
      reason: "string",
    },
    message: (data) =>
      `Penalty entry deleted for citizen ${data.citizenId} (${data.points} points)`,
  },

  [AuditEventType.PROFIT_CYCLE_CREATED]: {
    type: AuditEventType.PROFIT_CYCLE_CREATED,
    app: AppId.ProfitDistribution,
    data: {
      cycleId: "string",
      title: "string",
      collectionEndedAt: new Date(),
    },
    message: (data) =>
      `Profit distribution cycle created: "${data.title}" (${data.cycleId})`,
  },

  [AuditEventType.PROFIT_CYCLE_COLLECTION_ENDED]: {
    type: AuditEventType.PROFIT_CYCLE_COLLECTION_ENDED,
    app: AppId.ProfitDistribution,
    data: {
      cycleId: "string",
    },
    message: (data) =>
      `Profit distribution cycle collection ended (${data.cycleId})`,
  },

  [AuditEventType.PROFIT_CYCLE_PAYOUT_STARTED]: {
    type: AuditEventType.PROFIT_CYCLE_PAYOUT_STARTED,
    app: AppId.ProfitDistribution,
    data: {
      cycleId: "string",
    },
    message: (data) =>
      `Profit distribution cycle payout started (${data.cycleId})`,
  },

  [AuditEventType.PROFIT_CYCLE_PAYOUT_ENDED]: {
    type: AuditEventType.PROFIT_CYCLE_PAYOUT_ENDED,
    app: AppId.ProfitDistribution,
    data: {
      cycleId: "string",
    },
    message: (data) =>
      `Profit distribution cycle payout ended (${data.cycleId})`,
  },

  [AuditEventType.PROFIT_CYCLE_PARTICIPANT_UPDATED]: {
    type: AuditEventType.PROFIT_CYCLE_PARTICIPANT_UPDATED,
    app: AppId.ProfitDistribution,
    data: {
      cycleId: "string",
      changes: [
        {
          citizenId: "string",
          attribute: "string",
          enabled: true,
        },
      ],
    },
    message: (data) =>
      `Profit cycle participant updated (cycle: ${data.cycleId})`,
  },

  [AuditEventType.PROFIT_DISTRIBUTION_MY_ACCEPTED_TOGGLED]: {
    type: AuditEventType.PROFIT_DISTRIBUTION_MY_ACCEPTED_TOGGLED,
    app: AppId.ProfitDistribution,
    data: {
      cycleId: "string",
      citizenId: "string",
      value: true,
    },
    message: (data) =>
      `Profit distribution accepted toggled to ${data.value} (cycle: ${data.cycleId})`,
  },

  [AuditEventType.PROFIT_DISTRIBUTION_MY_CEDED_TOGGLED]: {
    type: AuditEventType.PROFIT_DISTRIBUTION_MY_CEDED_TOGGLED,
    app: AppId.ProfitDistribution,
    data: {
      cycleId: "string",
      citizenId: "string",
      value: true,
    },
    message: (data) =>
      `Profit distribution ceded toggled to ${data.value} (cycle: ${data.cycleId})`,
  },

  [AuditEventType.TASK_CREATED]: {
    type: AuditEventType.TASK_CREATED,
    app: AppId.Tasks,
    data: {
      taskIds: ["string"],
      visibility: "PUBLIC",
      rewardType: "TEXT",
    },
    message: () => `Task(s) created`,
  },

  [AuditEventType.TASK_COMPLETED]: {
    type: AuditEventType.TASK_COMPLETED,
    app: AppId.Tasks,
    data: {
      taskId: "string",
      completionistIds: ["string"],
      rewardType: "TEXT",
    },
    message: (data) => `Task completed (${data.taskId})`,
  },

  [AuditEventType.TASK_COMPLETED_V2]: {
    type: AuditEventType.TASK_COMPLETED_V2,
    app: AppId.Tasks,
    data: {
      taskId: "string",
      taskCompletionId: "string",
      completionistIds: ["string"],
      rewardType: "TEXT",
      completionCount: 1,
      repeatable: 1,
    },
    message: (data) =>
      `Task completed ${data.completionCount}/${data.repeatable} (${data.taskId})`,
  },

  [AuditEventType.TASK_COMPLETION_DELETED]: {
    type: AuditEventType.TASK_COMPLETION_DELETED,
    app: AppId.Tasks,
    data: {
      taskId: "string",
      taskCompletionId: "string",
      completionistIds: ["string"],
      deletedSilcTransactionIds: ["string"],
    },
    message: (data) =>
      `Task completion undone (task: ${data.taskId}, completion: ${data.taskCompletionId})`,
  },

  [AuditEventType.TASK_DELETED]: {
    type: AuditEventType.TASK_DELETED,
    app: AppId.Tasks,
    data: {
      taskId: "string",
      title: "string",
    },
    message: (data) => `Task deleted: "${data.title}" (${data.taskId})`,
  },

  [AuditEventType.TASK_CANCELLED]: {
    type: AuditEventType.TASK_CANCELLED,
    app: AppId.Tasks,
    data: {
      taskId: "string",
      title: "string",
    },
    message: (data) => `Task cancelled: "${data.title}" (${data.taskId})`,
  },

  [AuditEventType.TASK_ASSIGNMENTS_UPDATED]: {
    type: AuditEventType.TASK_ASSIGNMENTS_UPDATED,
    app: AppId.Tasks,
    data: {
      taskId: "string",
    },
    message: (data) => `Task assignments updated (${data.taskId})`,
  },

  [AuditEventType.TASK_TITLE_UPDATED]: {
    type: AuditEventType.TASK_TITLE_UPDATED,
    app: AppId.Tasks,
    data: {
      taskId: "string",
      previousTitle: "Old title",
      newTitle: "New title",
    },
    message: (data) =>
      `Task title updated: "${data.previousTitle}" → "${data.newTitle}"`,
  },

  [AuditEventType.TASK_DESCRIPTION_UPDATED]: {
    type: AuditEventType.TASK_DESCRIPTION_UPDATED,
    app: AppId.Tasks,
    data: {
      taskId: "string",
      previousDescription: "Old description",
      newDescription: "New description",
    },
    message: (data) => `Task description updated (${data.taskId})`,
  },

  [AuditEventType.TASK_EXPIRES_AT_UPDATED]: {
    type: AuditEventType.TASK_EXPIRES_AT_UPDATED,
    app: AppId.Tasks,
    data: {
      taskId: "string",
      previousExpiresAt: null,
      newExpiresAt: new Date(),
    },
    message: (data) => `Task expiry updated (${data.taskId})`,
  },

  [AuditEventType.TASK_REPEATABLE_UPDATED]: {
    type: AuditEventType.TASK_REPEATABLE_UPDATED,
    app: AppId.Tasks,
    data: {
      taskId: "string",
      previousRepeatable: 1,
      newRepeatable: 2,
    },
    message: (data) => `Task repeatable updated (${data.taskId})`,
  },

  [AuditEventType.TASK_REQUIRED_ROLES_UPDATED]: {
    type: AuditEventType.TASK_REQUIRED_ROLES_UPDATED,
    app: AppId.Tasks,
    data: {
      taskId: "string",
    },
    message: (data) => `Task required roles updated (${data.taskId})`,
  },

  [AuditEventType.TASK_REWARD_TEXT_UPDATED]: {
    type: AuditEventType.TASK_REWARD_TEXT_UPDATED,
    app: AppId.Tasks,
    data: {
      taskId: "string",
      previousValue: "Old reward",
      newValue: "New reward",
    },
    message: (data) => `Task reward text updated (${data.taskId})`,
  },

  [AuditEventType.TASK_REWARD_SILC_UPDATED]: {
    type: AuditEventType.TASK_REWARD_SILC_UPDATED,
    app: AppId.Tasks,
    data: {
      taskId: "string",
      previousValue: 10,
      newValue: 20,
    },
    message: (data) => `Task SILC reward updated (${data.taskId})`,
  },

  [AuditEventType.TASK_REWARD_NEW_SILC_UPDATED]: {
    type: AuditEventType.TASK_REWARD_NEW_SILC_UPDATED,
    app: AppId.Tasks,
    data: {
      taskId: "string",
      previousValue: 100,
      newValue: 200,
    },
    message: (data) => `Task new SILC reward updated (${data.taskId})`,
  },

  [AuditEventType.TASK_SELF_ASSIGNMENT_CREATED]: {
    type: AuditEventType.TASK_SELF_ASSIGNMENT_CREATED,
    app: AppId.Tasks,
    data: {
      taskId: "string",
      citizenId: "string",
    },
    message: (data) =>
      `Task self-assignment created (task: ${data.taskId}, citizen: ${data.citizenId})`,
  },

  [AuditEventType.TASK_SELF_ASSIGNMENT_DELETED]: {
    type: AuditEventType.TASK_SELF_ASSIGNMENT_DELETED,
    app: AppId.Tasks,
    data: {
      taskId: "string",
      citizenId: "string",
    },
    message: (data) =>
      `Task self-assignment deleted (task: ${data.taskId}, citizen: ${data.citizenId})`,
  },

  [AuditEventType.EVENT_POSITION_CREATED]: {
    type: AuditEventType.EVENT_POSITION_CREATED,
    app: AppId.Events,
    data: {
      eventId: "string",
      positionId: "string",
      name: "string",
      variantIds: ["string"],
      parentPositionId: "string",
    },
    message: (data) =>
      `Event position "${data.name}" created (event: ${data.eventId})`,
  },

  [AuditEventType.EVENT_POSITION_CREATED_V2]: {
    type: AuditEventType.EVENT_POSITION_CREATED_V2,
    app: AppId.Events,
    data: {
      eventId: "string",
      positionId: "string",
      name: "string",
      variantIds: ["string"],
      roleIds: ["string"],
      roleMatch: EventPositionRoleMatch.ANY,
      parentPositionId: "string",
    },
    message: (data) =>
      `Event position "${data.name}" created (event: ${data.eventId})`,
  },

  [AuditEventType.EVENT_POSITION_UPDATED]: {
    type: AuditEventType.EVENT_POSITION_UPDATED,
    app: AppId.Events,
    data: {
      eventId: "string",
      positionId: "string",
      previousName: "string",
      newName: "string",
    },
    message: (data) =>
      `Event position updated (event: ${data.eventId}, position: ${data.positionId})`,
  },

  [AuditEventType.EVENT_POSITION_UPDATED_V2]: {
    type: AuditEventType.EVENT_POSITION_UPDATED_V2,
    app: AppId.Events,
    data: {
      eventId: "string",
      positionId: "string",
      previousName: "string",
      newName: "string",
      previousFontSize: "string",
      newFontSize: "string",
      previousBackgroundColor: "string",
      newBackgroundColor: "string",
      previousTextColor: "string",
      newTextColor: "string",
    },
    message: (data) =>
      `Event position updated (event: ${data.eventId}, position: ${data.positionId})`,
  },

  [AuditEventType.EVENT_POSITION_UPDATED_V3]: {
    type: AuditEventType.EVENT_POSITION_UPDATED_V3,
    app: AppId.Events,
    data: {
      eventId: "string",
      positionId: "string",
      previousName: "string",
      newName: "string",
      previousFontSize: "string",
      newFontSize: "string",
      previousBackgroundColor: "string",
      newBackgroundColor: "string",
      previousTextColor: "string",
      newTextColor: "string",
      previousShowLiveStatus: true,
      newShowLiveStatus: false,
    },
    message: (data) =>
      `Event position updated (event: ${data.eventId}, position: ${data.positionId})`,
  },

  [AuditEventType.EVENT_POSITION_DELETED]: {
    type: AuditEventType.EVENT_POSITION_DELETED,
    app: AppId.Events,
    data: {
      eventId: "string",
      positionId: "string",
      name: "string",
    },
    message: (data) =>
      `Event position deleted (event: ${data.eventId}, position: ${data.positionId})`,
  },

  [AuditEventType.EVENT_MANAGERS_ASSIGNED]: {
    type: AuditEventType.EVENT_MANAGERS_ASSIGNED,
    app: AppId.Events,
    data: {
      eventId: "string",
      managerIds: ["string"],
    },
    message: (data) => `Event managers assigned (event: ${data.eventId})`,
  },

  [AuditEventType.EVENT_MANAGER_REMOVED]: {
    type: AuditEventType.EVENT_MANAGER_REMOVED,
    app: AppId.Events,
    data: {
      eventId: "string",
      managerId: "string",
    },
    message: (data) =>
      `Event manager removed (event: ${data.eventId}, manager: ${data.managerId})`,
  },

  [AuditEventType.EVENT_LINEUP_STATUS_CHANGED]: {
    type: AuditEventType.EVENT_LINEUP_STATUS_CHANGED,
    app: AppId.Events,
    data: {
      eventId: "string",
      enabled: true,
    },
    message: (data) =>
      `Event lineup ${data.enabled ? "enabled" : "disabled"} (event: ${data.eventId})`,
  },

  [AuditEventType.EVENT_PARTICIPATION_STATUS_CHANGED]: {
    type: AuditEventType.EVENT_PARTICIPATION_STATUS_CHANGED,
    app: AppId.Events,
    data: {
      eventId: "string",
      enabled: false,
      cancelledParticipantCount: 0,
      clearedPositionCount: 0,
      deletedApplicationCount: 0,
    },
    message: (data) =>
      data.enabled
        ? `Event participation enabled (event: ${data.eventId})`
        : `Event participation disabled (event: ${data.eventId}, cancelled sign-ups: ${data.cancelledParticipantCount}, cleared positions: ${data.clearedPositionCount}, deleted applications: ${data.deletedApplicationCount})`,
  },

  [AuditEventType.EVENT_BRIEFING_UPDATE_ANNOUNCED]: {
    type: AuditEventType.EVENT_BRIEFING_UPDATE_ANNOUNCED,
    app: AppId.Events,
    data: {
      eventId: "string",
    },
    message: (data) =>
      `Event briefing update announced (event: ${data.eventId})`,
  },

  [AuditEventType.EVENT_LINEUP_ORDER_CHANGED]: {
    type: AuditEventType.EVENT_LINEUP_ORDER_CHANGED,
    app: AppId.Events,
    data: {
      eventId: "string",
    },
    message: (data) => `Event lineup order changed (event: ${data.eventId})`,
  },

  [AuditEventType.EVENT_POSITION_CITIZEN_ASSIGNED]: {
    type: AuditEventType.EVENT_POSITION_CITIZEN_ASSIGNED,
    app: AppId.Events,
    data: {
      eventId: "string",
      positionId: "string",
      citizenId: "string",
    },
    message: (data) =>
      `Citizen assigned to event position (event: ${data.eventId}, citizen: ${data.citizenId})`,
  },

  [AuditEventType.EVENT_POSITION_CITIZEN_REMOVED]: {
    type: AuditEventType.EVENT_POSITION_CITIZEN_REMOVED,
    app: AppId.Events,
    data: {
      eventId: "string",
      positionId: "string",
      previousCitizenId: "string",
    },
    message: (data) =>
      `Citizen removed from event position (event: ${data.eventId}, previousCitizen: ${data.previousCitizenId})`,
  },

  [AuditEventType.EVENT_POSITION_NAME_UPDATED]: {
    type: AuditEventType.EVENT_POSITION_NAME_UPDATED,
    app: AppId.Events,
    data: {
      eventId: "string",
      positionId: "string",
      previousName: "string",
      newName: "string",
    },
    message: (data) =>
      `Event position name updated: "${data.previousName}" → "${data.newName}"`,
  },

  [AuditEventType.EVENT_POSITION_APPLICATION_CREATED]: {
    type: AuditEventType.EVENT_POSITION_APPLICATION_CREATED,
    app: AppId.Events,
    data: {
      eventId: "string",
      positionId: "string",
      citizenId: "string",
      applicationId: "string",
    },
    message: (data) =>
      `Application created for event position (event: ${data.eventId}, citizen: ${data.citizenId})`,
  },

  [AuditEventType.EVENT_POSITION_APPLICATION_DELETED]: {
    type: AuditEventType.EVENT_POSITION_APPLICATION_DELETED,
    app: AppId.Events,
    data: {
      eventId: "string",
      positionId: "string",
      citizenId: "string",
      applicationId: "string",
    },
    message: (data) =>
      `Application deleted for event position (event: ${data.eventId}, citizen: ${data.citizenId})`,
  },

  [AuditEventType.EVENT_LINEUP_COPIED]: {
    type: AuditEventType.EVENT_LINEUP_COPIED,
    app: AppId.Events,
    data: {
      sourceEventId: "string",
      targetEventId: "string",
    },
    message: (data) =>
      `Event lineup copied from ${data.sourceEventId} to ${data.targetEventId}`,
  },

  [AuditEventType.EVENT_POSITION_COPIED]: {
    type: AuditEventType.EVENT_POSITION_COPIED,
    app: AppId.Events,
    data: {
      sourceEventId: "string",
      sourcePositionId: "string",
      targetEventId: "string",
      targetPositionId: "string",
      placement: "after",
      positionCount: 0,
    },
    message: (data) =>
      `${data.positionCount} event position(s) copied from ${data.sourcePositionId} (event: ${data.sourceEventId}) ${data.placement} ${data.targetPositionId} (event: ${data.targetEventId})`,
  },

  [AuditEventType.EVENT_TEMPLATE_POSITION_CREATED]: {
    type: AuditEventType.EVENT_TEMPLATE_POSITION_CREATED,
    app: AppId.Events,
    data: {
      templateId: "string",
      positionId: "string",
      name: "string",
      variantIds: ["string"],
      parentPositionId: "string",
    },
    message: (data) =>
      `Event template position "${data.name}" created (template: ${data.templateId})`,
  },

  [AuditEventType.EVENT_TEMPLATE_POSITION_CREATED_V2]: {
    type: AuditEventType.EVENT_TEMPLATE_POSITION_CREATED_V2,
    app: AppId.Events,
    data: {
      templateId: "string",
      positionId: "string",
      name: "string",
      variantIds: ["string"],
      roleIds: ["string"],
      roleMatch: EventPositionRoleMatch.ANY,
      parentPositionId: "string",
    },
    message: (data) =>
      `Event template position "${data.name}" created (template: ${data.templateId})`,
  },

  [AuditEventType.EVENT_TEMPLATE_POSITION_UPDATED]: {
    type: AuditEventType.EVENT_TEMPLATE_POSITION_UPDATED,
    app: AppId.Events,
    data: {
      templateId: "string",
      positionId: "string",
      previousName: "string",
      newName: "string",
      previousFontSize: "string",
      newFontSize: "string",
      previousBackgroundColor: "string",
      newBackgroundColor: "string",
      previousTextColor: "string",
      newTextColor: "string",
    },
    message: (data) =>
      `Event template position updated (template: ${data.templateId}, position: ${data.positionId})`,
  },

  [AuditEventType.EVENT_TEMPLATE_POSITION_UPDATED_V2]: {
    type: AuditEventType.EVENT_TEMPLATE_POSITION_UPDATED_V2,
    app: AppId.Events,
    data: {
      templateId: "string",
      positionId: "string",
      previousName: "string",
      newName: "string",
      previousFontSize: "string",
      newFontSize: "string",
      previousBackgroundColor: "string",
      newBackgroundColor: "string",
      previousTextColor: "string",
      newTextColor: "string",
      previousShowLiveStatus: true,
      newShowLiveStatus: false,
    },
    message: (data) =>
      `Event template position updated (template: ${data.templateId}, position: ${data.positionId})`,
  },

  [AuditEventType.EVENT_TEMPLATE_POSITION_NAME_UPDATED]: {
    type: AuditEventType.EVENT_TEMPLATE_POSITION_NAME_UPDATED,
    app: AppId.Events,
    data: {
      templateId: "string",
      positionId: "string",
      previousName: "string",
      newName: "string",
    },
    message: (data) =>
      `Event template position name updated: "${data.previousName}" → "${data.newName}" (template: ${data.templateId})`,
  },

  [AuditEventType.EVENT_TEMPLATE_POSITION_DELETED]: {
    type: AuditEventType.EVENT_TEMPLATE_POSITION_DELETED,
    app: AppId.Events,
    data: {
      templateId: "string",
      positionId: "string",
      name: "string",
    },
    message: (data) =>
      `Event template position deleted (template: ${data.templateId}, position: ${data.positionId})`,
  },

  [AuditEventType.EVENT_TEMPLATE_LINEUP_ORDER_CHANGED]: {
    type: AuditEventType.EVENT_TEMPLATE_LINEUP_ORDER_CHANGED,
    app: AppId.Events,
    data: {
      templateId: "string",
    },
    message: (data) =>
      `Event template lineup order changed (template: ${data.templateId})`,
  },

  [AuditEventType.EVENT_TEMPLATE_POSITION_COPIED]: {
    type: AuditEventType.EVENT_TEMPLATE_POSITION_COPIED,
    app: AppId.Events,
    data: {
      sourceEventId: "string",
      sourceTemplateId: "string",
      sourcePositionId: "string",
      targetEventId: "string",
      targetTemplateId: "string",
      targetPositionId: "string",
      placement: "after",
      positionCount: 0,
    },
    message: (data) =>
      `${data.positionCount} position(s) copied from ${data.sourcePositionId} (${data.sourceTemplateId ? `template: ${data.sourceTemplateId}` : `event: ${data.sourceEventId}`}) ${data.placement} ${data.targetPositionId} (${data.targetTemplateId ? `template: ${data.targetTemplateId}` : `event: ${data.targetEventId}`})`,
  },

  [AuditEventType.EVENT_TEMPLATE_CREATED]: {
    type: AuditEventType.EVENT_TEMPLATE_CREATED,
    app: AppId.Events,
    data: {
      templateId: "string",
      name: "string",
    },
    message: (data) =>
      `Event template "${data.name}" created (${data.templateId})`,
  },

  [AuditEventType.EVENT_TEMPLATE_UPDATED]: {
    type: AuditEventType.EVENT_TEMPLATE_UPDATED,
    app: AppId.Events,
    data: {
      templateId: "string",
      previousName: "string",
      name: "string",
      visibility: "PUBLIC",
      visibilityRoleIds: ["string"],
      coverImageChanged: false,
    },
    message: (data) =>
      `Event template "${data.name}" updated (${data.templateId})`,
  },

  [AuditEventType.EVENT_TEMPLATE_UPDATED_V2]: {
    type: AuditEventType.EVENT_TEMPLATE_UPDATED_V2,
    app: AppId.Events,
    data: {
      templateId: "string",
      previousName: "string",
      name: "string",
      visibility: "PUBLIC",
      visibilityRoleIds: ["string"],
      coverImageChanged: false,
      participationEnabled: true,
    },
    message: (data) =>
      `Event template "${data.name}" updated (${data.templateId})`,
  },

  [AuditEventType.EVENT_TEMPLATE_UPDATED_V3]: {
    type: AuditEventType.EVENT_TEMPLATE_UPDATED_V3,
    app: AppId.Events,
    data: {
      templateId: "string",
      previousName: "string",
      name: "string",
      visibility: "PUBLIC",
      visibilityRoleIds: ["string"],
      coverImageChanged: false,
      participationEnabled: true,
      applicationRequired: false,
    },
    message: (data) =>
      `Event template "${data.name}" updated (${data.templateId})`,
  },

  [AuditEventType.EVENT_TEMPLATE_DUPLICATED]: {
    type: AuditEventType.EVENT_TEMPLATE_DUPLICATED,
    app: AppId.Events,
    data: {
      templateId: "string",
      name: "string",
      sourceTemplateId: "string",
      sourceName: "string",
      positionCount: 0,
      pageCount: 0,
    },
    message: (data) =>
      `Event template "${data.sourceName}" (${data.sourceTemplateId}) duplicated as "${data.name}" (${data.templateId})`,
  },

  [AuditEventType.EVENT_TEMPLATE_CREATED_FROM_EVENT]: {
    type: AuditEventType.EVENT_TEMPLATE_CREATED_FROM_EVENT,
    app: AppId.Events,
    data: {
      templateId: "string",
      name: "string",
      sourceEventId: "string",
      sourceEventName: "string",
      positionCount: 0,
      pageCount: 0,
    },
    message: (data) =>
      `Event "${data.sourceEventName}" (${data.sourceEventId}) saved as event template "${data.name}" (${data.templateId})`,
  },

  [AuditEventType.EVENT_TEMPLATE_DELETED]: {
    type: AuditEventType.EVENT_TEMPLATE_DELETED,
    app: AppId.Events,
    data: {
      templateId: "string",
      name: "string",
    },
    message: (data) =>
      `Event template "${data.name}" deleted (${data.templateId})`,
  },

  [AuditEventType.EVENT_TEMPLATE_RESTORED]: {
    type: AuditEventType.EVENT_TEMPLATE_RESTORED,
    app: AppId.Events,
    data: {
      templateId: "string",
      name: "string",
    },
    message: (data) =>
      `Event template "${data.name}" restored (${data.templateId})`,
  },

  [AuditEventType.EVENT_TEMPLATE_ROLE_ACCESS_UPDATED]: {
    type: AuditEventType.EVENT_TEMPLATE_ROLE_ACCESS_UPDATED,
    app: AppId.Events,
    data: {
      templateId: "string",
      readRoleIds: ["string"],
      editRoleIds: ["string"],
    },
    message: (data) =>
      `Event template shares updated (${data.templateId}): ${data.readRoleIds.length} read, ${data.editRoleIds.length} edit`,
  },

  [AuditEventType.EVENT_TEMPLATE_OWNERSHIP_TRANSFERRED]: {
    type: AuditEventType.EVENT_TEMPLATE_OWNERSHIP_TRANSFERRED,
    app: AppId.Events,
    data: {
      templateId: "string",
      name: "string",
      previousOwnerId: "string",
      newOwnerId: "string",
    },
    message: (data) =>
      `Event template "${data.name}" (${data.templateId}) transferred from ${data.previousOwnerId ?? "nobody"} to ${data.newOwnerId}`,
  },

  [AuditEventType.ACCESS_GRANTS_REPLACED]: {
    type: AuditEventType.ACCESS_GRANTS_REPLACED,
    app: SystemLogArea.Other,
    data: {
      itemKind: AccessItemKind.Event,
      itemId: "string",
      previousGrants: [],
      grants: [
        {
          granteeKind: AccessGranteeKind.Role,
          citizenId: null,
          roleId: "string",
          positionId: null,
          level: AccessLevel.View,
        },
      ],
    },
    message: (data) =>
      `Access of ${data.itemKind} ${data.itemId} replaced: ${formatAccessGrants(data.grants)} (before: ${formatAccessGrants(data.previousGrants)})`,
  },

  [AuditEventType.ACCESS_OWNER_TRANSFERRED]: {
    type: AuditEventType.ACCESS_OWNER_TRANSFERRED,
    app: SystemLogArea.Other,
    data: {
      itemKind: AccessItemKind.Event,
      itemId: "string",
      previousOwnerId: "string",
      newOwnerId: "string",
    },
    message: (data) =>
      `Owner of ${data.itemKind} ${data.itemId} transferred from ${data.previousOwnerId ?? "nobody"} to ${data.newOwnerId}`,
  },

  [AuditEventType.EVENT_CREATED_FROM_TEMPLATE]: {
    type: AuditEventType.EVENT_CREATED_FROM_TEMPLATE,
    app: AppId.Events,
    data: {
      eventId: "string",
      templateId: "string",
      templateName: "string",
    },
    message: (data) =>
      `Event ${data.eventId} created from template "${data.templateName}" (${data.templateId})`,
  },

  [AuditEventType.CITIZEN_CREATED]: {
    type: AuditEventType.CITIZEN_CREATED,
    app: AppId.Spynet,
    data: {
      citizenId: "string",
      spectrumId: "string",
    },
    message: (data) =>
      `Citizen created: ${data.spectrumId} (${data.citizenId})`,
  },

  [AuditEventType.CITIZEN_DELETED]: {
    type: AuditEventType.CITIZEN_DELETED,
    app: AppId.Spynet,
    data: {
      citizenId: "string",
      spectrumId: "string",
    },
    message: (data) =>
      `Citizen deleted: ${data.spectrumId} (${data.citizenId})`,
  },

  [AuditEventType.ENTITY_LOG_CREATED]: {
    type: AuditEventType.ENTITY_LOG_CREATED,
    app: AppId.Spynet,
    data: {
      entityId: "string",
      logId: "string",
      logType: "string",
    },
    message: (data) =>
      `Entity log created (entity: ${data.entityId}, type: ${data.logType})`,
  },

  [AuditEventType.ENTITY_LOG_UPDATED]: {
    type: AuditEventType.ENTITY_LOG_UPDATED,
    app: AppId.Spynet,
    data: {
      entityId: "string",
      logId: "string",
      logType: "string",
    },
    message: (data) =>
      `Entity log updated (entity: ${data.entityId}, log: ${data.logId})`,
  },

  [AuditEventType.ENTITY_LOG_DELETED]: {
    type: AuditEventType.ENTITY_LOG_DELETED,
    app: AppId.Spynet,
    data: {
      entityId: "string",
      logId: "string",
      logType: "string",
    },
    message: (data) =>
      `Entity log deleted (entity: ${data.entityId}, log: ${data.logId})`,
  },

  [AuditEventType.ORGANIZATION_CREATED]: {
    type: AuditEventType.ORGANIZATION_CREATED,
    app: AppId.Spynet,
    data: {
      organizationId: "string",
      spectrumId: "string",
      name: "string",
    },
    message: (data) =>
      `Organization created: "${data.name}" (${data.spectrumId})`,
  },

  [AuditEventType.ORGANIZATION_MEMBERSHIP_CREATED]: {
    type: AuditEventType.ORGANIZATION_MEMBERSHIP_CREATED,
    app: AppId.Spynet,
    data: {
      organizationId: "string",
      citizenId: "string",
      type: "MAIN",
    },
    message: (data) =>
      `Organization membership created (org: ${data.organizationId}, citizen: ${data.citizenId})`,
  },

  [AuditEventType.ORGANIZATION_MEMBERSHIP_REMOVED]: {
    type: AuditEventType.ORGANIZATION_MEMBERSHIP_REMOVED,
    app: AppId.Spynet,
    data: {
      organizationId: "string",
      citizenId: "string",
    },
    message: (data) =>
      `Organization membership removed (org: ${data.organizationId}, citizen: ${data.citizenId})`,
  },

  [AuditEventType.ORGANIZATION_MEMBERSHIP_CONFIRMED]: {
    type: AuditEventType.ORGANIZATION_MEMBERSHIP_CONFIRMED,
    app: AppId.Spynet,
    data: {
      historyEntryId: "string",
      citizenId: "string",
      confirmed: "CONFIRMED",
    },
    message: (data) =>
      `Organization membership confirmation updated (citizen: ${data.citizenId})`,
  },

  [AuditEventType.CLASSIFICATION_LEVEL_CREATED]: {
    type: AuditEventType.CLASSIFICATION_LEVEL_CREATED,
    app: AppId.Spynet,
    data: {
      classificationLevelId: "string",
      name: "string",
    },
    message: (data) => `Classification level created: "${data.name}"`,
  },

  [AuditEventType.CLASSIFICATION_LEVEL_UPDATED]: {
    type: AuditEventType.CLASSIFICATION_LEVEL_UPDATED,
    app: AppId.Spynet,
    data: {
      classificationLevelId: "string",
      previousName: "string",
      newName: "string",
    },
    message: (data) =>
      `Classification level updated: "${data.previousName}" → "${data.newName}"`,
  },

  [AuditEventType.CLASSIFICATION_LEVEL_DELETED]: {
    type: AuditEventType.CLASSIFICATION_LEVEL_DELETED,
    app: AppId.Spynet,
    data: {
      classificationLevelId: "string",
      name: "string",
    },
    message: (data) => `Classification level deleted: "${data.name}"`,
  },

  [AuditEventType.NOTE_TYPE_CREATED]: {
    type: AuditEventType.NOTE_TYPE_CREATED,
    app: AppId.Spynet,
    data: {
      noteTypeId: "string",
      name: "string",
    },
    message: (data) => `Note type created: "${data.name}"`,
  },

  [AuditEventType.NOTE_TYPE_UPDATED]: {
    type: AuditEventType.NOTE_TYPE_UPDATED,
    app: AppId.Spynet,
    data: {
      noteTypeId: "string",
      previousName: "string",
      newName: "string",
    },
    message: (data) =>
      `Note type updated: "${data.previousName}" → "${data.newName}"`,
  },

  [AuditEventType.NOTE_TYPE_DELETED]: {
    type: AuditEventType.NOTE_TYPE_DELETED,
    app: AppId.Spynet,
    data: {
      noteTypeId: "string",
      name: "string",
    },
    message: (data) => `Note type deleted: "${data.name}"`,
  },

  [AuditEventType.UPLOAD_CREATED]: {
    type: AuditEventType.UPLOAD_CREATED,
    app: AppId.Uploads,
    data: {
      uploadId: "string",
      fileName: "file.png",
      mimeType: "image/png",
    },
    message: (data) => `File uploaded: "${data.fileName}" (${data.mimeType})`,
  },

  [AuditEventType.RESOURCE_IMAGE_ASSIGNED]: {
    type: AuditEventType.RESOURCE_IMAGE_ASSIGNED,
    app: AppId.Uploads,
    data: {
      resourceType: "manufacturer",
      resourceId: "string",
      resourceAttribute: "imageId",
      imageId: "string",
    },
    message: (data) =>
      `Image assigned to ${data.resourceType} ${data.resourceId}`,
  },

  [AuditEventType.EMAIL_VERIFIED]: {
    type: AuditEventType.EMAIL_VERIFIED,
    app: AppId.Account,
    data: {
      userId: "string",
    },
    message: (data) => `Email verified for user ${data.userId}`,
  },

  [AuditEventType.EMAIL_CONFIRMATION_REQUESTED]: {
    type: AuditEventType.EMAIL_CONFIRMATION_REQUESTED,
    app: AppId.Account,
    data: {
      userId: "string",
      email: "user@example.com",
    },
    message: (data) =>
      `Email confirmation requested for user ${data.userId} (${data.email})`,
  },

  [AuditEventType.EMAIL_VERIFIED_VIA_TOKEN]: {
    type: AuditEventType.EMAIL_VERIFIED_VIA_TOKEN,
    app: AppId.Account,
    data: {
      userId: "string",
    },
    message: (data) => `Email verified via token for user ${data.userId}`,
  },

  [AuditEventType.USER_BANNED]: {
    type: AuditEventType.USER_BANNED,
    app: AppId.Iam,
    data: {
      userId: "string",
      reason: "string",
    },
    message: (data) =>
      `User ${data.userId} banned${data.reason ? ` (reason: ${data.reason})` : ""}`,
  },

  [AuditEventType.USER_UNBANNED]: {
    type: AuditEventType.USER_UNBANNED,
    app: AppId.Iam,
    data: {
      userId: "string",
    },
    message: (data) => `User ${data.userId} unbanned`,
  },

  [AuditEventType.USER_LOGIN_BLOCKED]: {
    type: AuditEventType.USER_LOGIN_BLOCKED,
    app: AppId.Iam,
    data: {
      userId: "string",
    },
    message: (data) => `Login attempt of banned user ${data.userId} blocked`,
  },

  [AuditEventType.WIKI_PAGE_CREATED]: {
    type: AuditEventType.WIKI_PAGE_CREATED,
    app: AppId.Wiki,
    data: {
      pageId: "string",
      title: "string",
      parentId: null,
    },
    message: (data) => `Wiki page created: "${data.title}" (${data.pageId})`,
  },

  [AuditEventType.WIKI_PAGE_UPDATED]: {
    type: AuditEventType.WIKI_PAGE_UPDATED,
    app: AppId.Wiki,
    data: {
      pageId: "string",
    },
    message: (data) => `Wiki page content updated (${data.pageId})`,
  },

  [AuditEventType.WIKI_PAGE_RENAMED]: {
    type: AuditEventType.WIKI_PAGE_RENAMED,
    app: AppId.Wiki,
    data: {
      pageId: "string",
      previousTitle: "string",
      newTitle: "string",
    },
    message: (data) =>
      `Wiki page renamed from "${data.previousTitle}" to "${data.newTitle}" (${data.pageId})`,
  },

  [AuditEventType.WIKI_PAGE_MOVED]: {
    type: AuditEventType.WIKI_PAGE_MOVED,
    app: AppId.Wiki,
    data: {
      pageId: "string",
      previousParentId: null,
      newParentId: "string",
    },
    message: (data) => `Wiki page moved (${data.pageId})`,
  },

  [AuditEventType.WIKI_PAGE_DUPLICATED]: {
    type: AuditEventType.WIKI_PAGE_DUPLICATED,
    app: AppId.Wiki,
    data: {
      pageId: "string",
      sourcePageId: "string",
      title: "string",
      parentId: null,
      duplicatedPageIds: ["string"],
      mirroredChildren: true,
    },
    message: (data) =>
      `Wiki page duplicated: "${data.title}" (${data.pageId}) from ${data.sourcePageId}`,
  },

  [AuditEventType.WIKI_PAGE_COPIED]: {
    type: AuditEventType.WIKI_PAGE_COPIED,
    app: AppId.Wiki,
    data: {
      pageId: "string",
      sourcePageId: "string",
      title: "string",
      parentId: null,
      rootPageId: "string",
    },
    message: (data) =>
      `Wiki page copied: "${data.title}" (${data.pageId}) from ${data.sourcePageId}`,
  },

  [AuditEventType.WIKI_PAGE_PERMISSIONS_UPDATED]: {
    type: AuditEventType.WIKI_PAGE_PERMISSIONS_UPDATED,
    app: AppId.Wiki,
    data: {
      pageId: "string",
      visibility: "RESTRICTED",
      editability: "INHERIT",
      imageUploadability: "INHERIT",
      attachmentUploadability: "EDITORS",
      readRoleIds: ["string"],
      editRoleIds: [],
      adminRoleIds: [],
      cascaded: false,
    },
    message: (data) => `Wiki page permissions updated (${data.pageId})`,
  },

  [AuditEventType.WIKI_PAGE_EVENT_SCOPES_UPDATED]: {
    type: AuditEventType.WIKI_PAGE_EVENT_SCOPES_UPDATED,
    app: AppId.Wiki,
    data: {
      pageId: "string",
      eventId: "string",
      readScope: "PARTICIPANTS",
      readScopePositionId: null,
      editScope: "MANAGERS",
      editScopePositionId: null,
    },
    message: (data) =>
      `Event wiki page scopes updated (${data.pageId}, event ${data.eventId})`,
  },

  [AuditEventType.WIKI_PAGE_TEMPLATE_SCOPES_UPDATED]: {
    type: AuditEventType.WIKI_PAGE_TEMPLATE_SCOPES_UPDATED,
    app: AppId.Wiki,
    data: {
      pageId: "string",
      templateId: "string",
      readScope: "PARTICIPANTS",
      readScopePositionId: null,
      editScope: "MANAGERS",
      editScopePositionId: null,
      imageUploadability: "INHERIT",
      attachmentUploadability: "INHERIT",
    },
    message: (data) =>
      `Event template briefing page scopes updated (${data.pageId}, template ${data.templateId})`,
  },

  [AuditEventType.WIKI_PAGE_PERMISSIONS_UPDATED_V2]: {
    type: AuditEventType.WIKI_PAGE_PERMISSIONS_UPDATED_V2,
    app: AppId.Wiki,
    data: {
      pageId: "string",
      visibility: "RESTRICTED",
      editability: "RESTRICTED",
      imageUploadability: "INHERIT",
      attachmentUploadability: "EDITORS",
      grants: [
        {
          granteeKind: AccessGranteeKind.Citizen,
          citizenId: "string",
          roleId: null,
          positionId: null,
          level: AccessLevel.Edit,
        },
      ],
      cascaded: false,
    },
    message: (data) =>
      `Wiki page permissions updated (${data.pageId}): ${formatAccessGrants(data.grants)}`,
  },

  [AuditEventType.WIKI_PAGE_EVENT_SCOPES_UPDATED_V2]: {
    type: AuditEventType.WIKI_PAGE_EVENT_SCOPES_UPDATED_V2,
    app: AppId.Wiki,
    data: {
      pageId: "string",
      eventId: "string",
      viewAudience: "participants",
      viewPositionId: null,
      editAudience: "managers",
      editPositionId: null,
      imageUploadability: "INHERIT",
      attachmentUploadability: "INHERIT",
    },
    message: (data) =>
      `Event briefing page audiences updated (${data.pageId}, event ${data.eventId}): view ${data.viewAudience}, edit ${data.editAudience}`,
  },

  [AuditEventType.WIKI_PAGE_TEMPLATE_SCOPES_UPDATED_V2]: {
    type: AuditEventType.WIKI_PAGE_TEMPLATE_SCOPES_UPDATED_V2,
    app: AppId.Wiki,
    data: {
      pageId: "string",
      templateId: "string",
      viewAudience: "participants",
      viewPositionId: null,
      editAudience: "managers",
      editPositionId: null,
      imageUploadability: "INHERIT",
      attachmentUploadability: "INHERIT",
    },
    message: (data) =>
      `Event template briefing page audiences updated (${data.pageId}, template ${data.templateId}): view ${data.viewAudience}, edit ${data.editAudience}`,
  },

  [AuditEventType.WIKI_PAGE_ROLE_ACCESS_PRUNED]: {
    type: AuditEventType.WIKI_PAGE_ROLE_ACCESS_PRUNED,
    app: AppId.Wiki,
    data: {
      pageId: "string",
      removedRoleIds: ["string"],
      trigger: "PERMISSIONS_UPDATED",
    },
    message: (data) =>
      `Wiki page role access pruned (${data.pageId}): ${data.removedRoleIds.length} role(s) removed`,
  },

  [AuditEventType.WIKI_PAGE_PERMISSIONS_RESET_BY_MOVE]: {
    type: AuditEventType.WIKI_PAGE_PERMISSIONS_RESET_BY_MOVE,
    app: AppId.Wiki,
    data: {
      pageId: "string",
      movedPageId: "string",
      newParentId: null,
    },
    message: (data) =>
      `Wiki page permissions reset by move (${data.pageId}), moved page ${data.movedPageId}`,
  },

  [AuditEventType.WIKI_PAGE_OWNERSHIP_TRANSFERRED]: {
    type: AuditEventType.WIKI_PAGE_OWNERSHIP_TRANSFERRED,
    app: AppId.Wiki,
    data: {
      pageId: "string",
      previousOwnerId: "string",
      newOwnerId: null,
      cascaded: false,
    },
    message: (data) => `Wiki page ownership transferred (${data.pageId})`,
  },

  [AuditEventType.WIKI_PAGE_DELETED]: {
    type: AuditEventType.WIKI_PAGE_DELETED,
    app: AppId.Wiki,
    data: {
      pageId: "string",
      title: "string",
      subtreePageIds: ["string"],
    },
    message: (data) => `Wiki page deleted: "${data.title}" (${data.pageId})`,
  },

  [AuditEventType.WIKI_PAGE_RESTORED]: {
    type: AuditEventType.WIKI_PAGE_RESTORED,
    app: AppId.Wiki,
    data: {
      pageId: "string",
      title: "string",
      restoredPageIds: ["string"],
    },
    message: (data) => `Wiki page restored: "${data.title}" (${data.pageId})`,
  },

  [AuditEventType.WIKI_PAGE_DESTROYED]: {
    type: AuditEventType.WIKI_PAGE_DESTROYED,
    app: AppId.Wiki,
    data: {
      pageId: "string",
      title: "string",
      destroyedPageIds: ["string"],
    },
    message: (data) =>
      `Wiki page permanently deleted: "${data.title}" (${data.pageId})`,
  },

  [AuditEventType.WIKI_SETTINGS_UPDATED]: {
    type: AuditEventType.WIKI_SETTINGS_UPDATED,
    app: AppId.Wiki,
    data: {
      setting: "string",
      value: "string",
    },
    message: (data) => `Wiki settings updated: ${data.setting}`,
  },

  [AuditEventType.WIKI_PAGE_REPORTED]: {
    type: AuditEventType.WIKI_PAGE_REPORTED,
    app: AppId.Wiki,
    data: {
      reportId: "string",
      pageId: "string",
      uploadId: "string",
    },
    message: (data) => `Wiki page reported (${data.pageId})`,
  },

  [AuditEventType.WIKI_PAGE_REPORT_RESOLVED]: {
    type: AuditEventType.WIKI_PAGE_REPORT_RESOLVED,
    app: AppId.Wiki,
    data: {
      reportId: "string",
      pageId: "string",
    },
    message: (data) => `Wiki page report resolved (${data.pageId})`,
  },

  [AuditEventType.WIKI_PAGE_SNAPSHOT_RESTORED]: {
    type: AuditEventType.WIKI_PAGE_SNAPSHOT_RESTORED,
    app: AppId.Wiki,
    data: {
      pageId: "string",
      snapshotId: "string",
    },
    message: (data) => `Wiki page snapshot restored (${data.pageId})`,
  },

  [AuditEventType.WIKI_PAGE_CONTENT_IMPORTED]: {
    type: AuditEventType.WIKI_PAGE_CONTENT_IMPORTED,
    app: AppId.Wiki,
    data: {
      pageId: "string",
    },
    message: (data) => `Wiki page content imported (${data.pageId})`,
  },

  [AuditEventType.WIKI_PAGE_SIDEBAR_MODE_UPDATED]: {
    type: AuditEventType.WIKI_PAGE_SIDEBAR_MODE_UPDATED,
    app: AppId.Wiki,
    data: {
      pageId: "string",
      previousSidebarMode: "VISIBLE",
      newSidebarMode: "CHILDREN_HIDDEN",
    },
    message: (data) =>
      `Wiki page sidebar mode changed from ${data.previousSidebarMode} to ${data.newSidebarMode} (${data.pageId})`,
  },

  [AuditEventType.WIKI_PAGE_TAGS_UPDATED]: {
    type: AuditEventType.WIKI_PAGE_TAGS_UPDATED,
    app: AppId.Wiki,
    data: {
      pageId: "string",
      addedTagNames: ["string"],
      removedTagNames: [],
    },
    message: (data) => `Wiki page tags updated (${data.pageId})`,
  },

  [AuditEventType.WIKI_PAGE_ICON_UPDATED]: {
    type: AuditEventType.WIKI_PAGE_ICON_UPDATED,
    app: AppId.Wiki,
    data: {
      pageId: "string",
      iconId: null,
    },
    message: (data) =>
      data.iconId
        ? `Wiki page icon updated (${data.pageId})`
        : `Wiki page icon removed (${data.pageId})`,
  },

  [AuditEventType.WIKI_PAGE_FAVORITE_ADDED]: {
    type: AuditEventType.WIKI_PAGE_FAVORITE_ADDED,
    app: AppId.Wiki,
    data: {
      pageId: "string",
      citizenId: "string",
    },
    message: (data) => `Wiki page saved as a favorite (${data.pageId})`,
  },

  [AuditEventType.WIKI_PAGE_FAVORITE_REMOVED]: {
    type: AuditEventType.WIKI_PAGE_FAVORITE_REMOVED,
    app: AppId.Wiki,
    data: {
      pageId: "string",
      citizenId: "string",
    },
    message: (data) => `Wiki page removed from favorites (${data.pageId})`,
  },

  [AuditEventType.WIKI_PAGE_VISITED]: {
    type: AuditEventType.WIKI_PAGE_VISITED,
    app: AppId.Wiki,
    data: {
      pageId: "string",
      citizenId: "string",
    },
    message: (data) => `Wiki page visited (${data.pageId})`,
  },

  [AuditEventType.WIKI_CITIZEN_MENTIONS_SWEPT]: {
    type: AuditEventType.WIKI_CITIZEN_MENTIONS_SWEPT,
    app: AppId.Wiki,
    data: {
      notifiedCount: 0,
      suppressedCount: 0,
    },
    message: (data) =>
      `Swept pending wiki citizen mentions: ${data.notifiedCount} notified, ${data.suppressedCount} suppressed`,
  },

  [AuditEventType.TRASHED_WIKI_PAGES_PURGED]: {
    type: AuditEventType.TRASHED_WIKI_PAGES_PURGED,
    app: AppId.Wiki,
    data: {
      count: 0,
    },
    message: (data) => `Permanently deleted ${data.count} trashed wiki page(s)`,
  },

  [AuditEventType.ORPHANED_WIKI_TAGS_PURGED]: {
    type: AuditEventType.ORPHANED_WIKI_TAGS_PURGED,
    app: AppId.Wiki,
    data: {
      count: 0,
    },
    message: (data) => `Deleted ${data.count} orphaned wiki tag(s)`,
  },

  [AuditEventType.MANUFACTURER_CREATED]: {
    type: AuditEventType.MANUFACTURER_CREATED,
    app: AppId.Fleet,
    data: {
      manufacturerId: "string",
      name: "string",
    },
    message: (data) =>
      `Manufacturer ${data.name} created (${data.manufacturerId})`,
  },

  [AuditEventType.SERIES_CREATED]: {
    type: AuditEventType.SERIES_CREATED,
    app: AppId.Fleet,
    data: {
      seriesId: "string",
      name: "string",
      manufacturerId: "string",
    },
    message: (data) => `Series ${data.name} created (${data.seriesId})`,
  },

  [AuditEventType.ENTITY_LOG_CONFIRMED]: {
    type: AuditEventType.ENTITY_LOG_CONFIRMED,
    app: AppId.Spynet,
    data: {
      entityId: "string",
      logId: "string",
      logType: "string",
      confirmed: "confirmed",
    },
    message: (data) =>
      data.confirmed === "confirmed"
        ? `Entity log ${data.logType} confirmed (${data.logId})`
        : `Entity log ${data.logType} marked as a false report (${data.logId})`,
  },

  [AuditEventType.CAREER_FLOW_UPDATED]: {
    type: AuditEventType.CAREER_FLOW_UPDATED,
    app: AppId.Career,
    data: {
      flowId: "string",
      nodeCount: 0,
      edgeCount: 0,
    },
    message: (data) =>
      `Career flow updated to ${data.nodeCount} node(s) and ${data.edgeCount} edge(s) (${data.flowId})`,
  },

  [AuditEventType.CAREER_FLOW_CREATED]: {
    type: AuditEventType.CAREER_FLOW_CREATED,
    app: AppId.Career,
    data: {
      flowId: "string",
      name: "string",
      slug: "string",
    },
    message: (data) =>
      `Career flow "${data.name}" created with slug "${data.slug}" (${data.flowId})`,
  },

  [AuditEventType.CAREER_FLOW_DUPLICATED]: {
    type: AuditEventType.CAREER_FLOW_DUPLICATED,
    app: AppId.Career,
    data: {
      flowId: "string",
      name: "string",
      slug: "string",
      sourceFlowId: "string",
      nodeCount: 0,
      edgeCount: 0,
    },
    message: (data) =>
      `Career flow ${data.sourceFlowId} duplicated as "${data.name}" with slug "${data.slug}", ${data.nodeCount} node(s) and ${data.edgeCount} edge(s) (${data.flowId})`,
  },

  [AuditEventType.CAREER_FLOW_RENAMED]: {
    type: AuditEventType.CAREER_FLOW_RENAMED,
    app: AppId.Career,
    data: {
      flowId: "string",
      previousName: "string",
      name: "string",
      previousSlug: "string",
      slug: "string",
    },
    message: (data) =>
      `Career flow renamed from "${data.previousName}" (${data.previousSlug}) to "${data.name}" (${data.slug}) (${data.flowId})`,
  },

  [AuditEventType.CAREER_FLOWS_REORDERED]: {
    type: AuditEventType.CAREER_FLOWS_REORDERED,
    app: AppId.Career,
    data: {
      flowIds: ["string"],
    },
    message: (data) => `Career flows reordered to ${data.flowIds.join(", ")}`,
  },

  [AuditEventType.CAREER_FLOW_DELETED]: {
    type: AuditEventType.CAREER_FLOW_DELETED,
    app: AppId.Career,
    data: {
      flowId: "string",
      name: "string",
      slug: "string",
    },
    message: (data) =>
      `Career flow "${data.name}" (${data.slug}) deleted (${data.flowId})`,
  },

  [AuditEventType.CAREER_FLOW_RESTORED]: {
    type: AuditEventType.CAREER_FLOW_RESTORED,
    app: AppId.Career,
    data: {
      flowId: "string",
      name: "string",
      slug: "string",
    },
    message: (data) =>
      `Career flow "${data.name}" restored with slug "${data.slug}" (${data.flowId})`,
  },

  [AuditEventType.CAREER_FLOW_ROLE_ACCESS_UPDATED]: {
    type: AuditEventType.CAREER_FLOW_ROLE_ACCESS_UPDATED,
    app: AppId.Career,
    data: {
      flowId: "string",
      readRoleIds: ["string"],
      updateRoleIds: ["string"],
    },
    message: (data) =>
      `Career flow role access updated to ${data.readRoleIds.length} reading and ${data.updateRoleIds.length} editing role(s) (${data.flowId})`,
  },

  [AuditEventType.IAM_SETTING_UPDATED]: {
    type: AuditEventType.IAM_SETTING_UPDATED,
    app: AppId.Iam,
    data: {
      key: "string",
      value: "string",
    },
    message: (data) => `IAM setting updated: ${data.key}`,
  },

  [AuditEventType.SILC_SETTING_UPDATED]: {
    type: AuditEventType.SILC_SETTING_UPDATED,
    app: AppId.Silc,
    data: {
      key: "string",
      value: "string",
    },
    message: (data) => `SILC setting ${data.key} set to ${data.value}`,
  },

  [AuditEventType.SILC_ALL_EXPIRED]: {
    type: AuditEventType.SILC_ALL_EXPIRED,
    app: AppId.Silc,
    data: {
      citizenCount: 0,
      expiredValue: 0,
    },
    message: (data) =>
      `Expired ${data.expiredValue} SILC of ${data.citizenCount} citizen(s)`,
  },

  [AuditEventType.SILC_ALL_EXPIRED_V2]: {
    type: AuditEventType.SILC_ALL_EXPIRED_V2,
    app: AppId.Silc,
    data: {
      expiredCitizenCount: 0,
      expiredValue: 0,
      resetCitizenCount: 0,
      resetValue: 0,
    },
    message: (data) =>
      `Expired ${data.expiredValue} SILC of ${data.expiredCitizenCount} citizen(s) and booked the negative balances of ${data.resetCitizenCount} citizen(s) (${data.resetValue} SILC) to 0`,
  },

  [AuditEventType.SILC_BALANCES_REFRESHED]: {
    type: AuditEventType.SILC_BALANCES_REFRESHED,
    app: AppId.Silc,
    data: {
      citizenCount: 0,
    },
    message: (data) =>
      `Recalculated the SILC balances of ${data.citizenCount} citizen(s)`,
  },

  [AuditEventType.ROLE_SALARIES_DISBURSED]: {
    type: AuditEventType.ROLE_SALARIES_DISBURSED,
    app: AppId.Silc,
    data: {
      roleIds: ["string"],
      transactionCount: 0,
      disbursedValue: 0,
    },
    message: (data) =>
      `Disbursed ${data.disbursedValue} SILC in ${data.transactionCount} salary transaction(s) for ${data.roleIds.length} role(s)`,
  },

  [AuditEventType.NOTIFICATION_SETTINGS_UPDATED]: {
    type: AuditEventType.NOTIFICATION_SETTINGS_UPDATED,
    app: SystemLogArea.Notifications,
    data: {
      citizenId: "string",
      enabled: [{ notificationType: "string", channel: "string" }],
      disabled: [],
    },
    message: (data) =>
      `Notification settings updated: ${data.enabled.length} enabled, ${data.disabled.length} disabled`,
  },

  [AuditEventType.INBOX_AUTO_OPEN_SETTING_UPDATED]: {
    type: AuditEventType.INBOX_AUTO_OPEN_SETTING_UPDATED,
    app: SystemLogArea.Notifications,
    data: {
      citizenId: "string",
      enabled: false,
    },
    message: (data) =>
      `Citizen ${data.citizenId} switched the automatic opening of the inbox ${data.enabled ? "on" : "off"}`,
  },

  [AuditEventType.ON_SITE_NOTIFICATIONS_CREATED]: {
    type: AuditEventType.ON_SITE_NOTIFICATIONS_CREATED,
    app: SystemLogArea.Notifications,
    data: {
      count: 0,
      notificationTypes: ["string"],
    },
    message: (data) =>
      `Created ${data.count} on-site notification(s) of type ${data.notificationTypes.join(", ")}`,
  },

  [AuditEventType.ON_SITE_NOTIFICATIONS_READ]: {
    type: AuditEventType.ON_SITE_NOTIFICATIONS_READ,
    app: SystemLogArea.Notifications,
    data: {
      citizenId: "string",
      count: 0,
    },
    message: (data) => `Marked ${data.count} notification(s) as read`,
  },

  [AuditEventType.ON_SITE_NOTIFICATIONS_ALL_READ]: {
    type: AuditEventType.ON_SITE_NOTIFICATIONS_ALL_READ,
    app: SystemLogArea.Notifications,
    data: {
      citizenId: "string",
      count: 0,
    },
    message: (data) =>
      `Marked all ${data.count} unread notification(s) as read`,
  },

  [AuditEventType.ON_SITE_NOTIFICATION_UNREAD]: {
    type: AuditEventType.ON_SITE_NOTIFICATION_UNREAD,
    app: SystemLogArea.Notifications,
    data: {
      citizenId: "string",
      notificationId: "string",
    },
    message: (data) => `Marked notification ${data.notificationId} as unread`,
  },

  [AuditEventType.ON_SITE_NOTIFICATION_ARCHIVED]: {
    type: AuditEventType.ON_SITE_NOTIFICATION_ARCHIVED,
    app: SystemLogArea.Notifications,
    data: {
      citizenId: "string",
      notificationId: "string",
    },
    message: (data) => `Archived notification ${data.notificationId}`,
  },

  [AuditEventType.ON_SITE_NOTIFICATIONS_READ_ARCHIVED]: {
    type: AuditEventType.ON_SITE_NOTIFICATIONS_READ_ARCHIVED,
    app: SystemLogArea.Notifications,
    data: {
      citizenId: "string",
      count: 0,
    },
    message: (data) => `Archived ${data.count} read notification(s)`,
  },

  [AuditEventType.ON_SITE_NOTIFICATION_UNARCHIVED]: {
    type: AuditEventType.ON_SITE_NOTIFICATION_UNARCHIVED,
    app: SystemLogArea.Notifications,
    data: {
      citizenId: "string",
      notificationId: "string",
    },
    message: (data) => `Restored notification ${data.notificationId}`,
  },

  [AuditEventType.IRRELEVANT_ON_SITE_NOTIFICATIONS_ARCHIVED]: {
    type: AuditEventType.IRRELEVANT_ON_SITE_NOTIFICATIONS_ARCHIVED,
    app: SystemLogArea.Notifications,
    data: {
      count: 0,
    },
    message: (data) =>
      `Archived ${data.count} on-site notification(s) which aren't relevant anymore`,
  },

  [AuditEventType.WEB_PUSH_SUBSCRIPTIONS_PRUNED]: {
    type: AuditEventType.WEB_PUSH_SUBSCRIPTIONS_PRUNED,
    app: SystemLogArea.Notifications,
    data: {
      count: 0,
      reason: "expired",
    },
    message: (data) =>
      `Deleted ${data.count} ${data.reason} Web Push subscription(s)`,
  },

  [AuditEventType.WEB_PUSH_SUBSCRIPTIONS_PRUNED_V2]: {
    type: AuditEventType.WEB_PUSH_SUBSCRIPTIONS_PRUNED_V2,
    app: SystemLogArea.Notifications,
    data: {
      reason: WebPushPruneReason.Expired,
      subscriptions: [
        {
          subscriptionId: "string",
          citizenId: "string",
          userAgent: "string",
          statusCode: 410,
        },
      ],
    },
    message: (data) =>
      `Deleted ${data.subscriptions.length} Web Push subscription(s) (reason: ${data.reason}): ${data.subscriptions.map(formatPrunedWebPushSubscription).join(", ")}`,
  },

  [AuditEventType.CHANGELOG_ENTRIES_SEEN]: {
    type: AuditEventType.CHANGELOG_ENTRIES_SEEN,
    app: AppId.Changelog,
    data: {
      citizenId: "string",
      count: 0,
    },
    message: (data) => `Read ${data.count} new changelog entry/entries`,
  },

  [AuditEventType.UNUSED_UPLOADS_DELETED]: {
    type: AuditEventType.UNUSED_UPLOADS_DELETED,
    app: AppId.Uploads,
    data: {
      databaseCount: 0,
      bucketCount: 0,
    },
    message: (data) =>
      `Deleted ${data.databaseCount} unused upload(s) and ${data.bucketCount} orphaned bucket object(s)`,
  },

  [AuditEventType.UPLOAD_DELETED]: {
    type: AuditEventType.UPLOAD_DELETED,
    app: AppId.Uploads,
    data: {
      uploadId: "string",
      fileName: "file.png",
      mimeType: "image/png",
      uploadedById: "string",
      locations: ["Rollen-Icon: Aufklärer"],
    },
    message: (data) =>
      `Deleted upload "${data.fileName}" (${data.mimeType}) of user ${data.uploadedById}, used at: ${
        data.locations.length > 0 ? data.locations.join(", ") : "nowhere"
      }`,
  },

  [AuditEventType.UPLOAD_DELETED_V2]: {
    type: AuditEventType.UPLOAD_DELETED_V2,
    app: AppId.Uploads,
    data: {
      uploadId: "string",
      fileName: "file.png",
      mimeType: "image/png",
      uploadedById: "string",
      locations: ["Rollen-Icon: Aufklärer"],
    },
    message: (data) =>
      `Deleted upload "${data.fileName}" (${data.mimeType}) of ${
        data.uploadedById ? `user ${data.uploadedById}` : "an unknown user"
      }, used at: ${
        data.locations.length > 0 ? data.locations.join(", ") : "nowhere"
      }`,
  },

  [AuditEventType.EVENT_IMPORTED_FROM_DISCORD]: {
    type: AuditEventType.EVENT_IMPORTED_FROM_DISCORD,
    app: AppId.Events,
    data: {
      eventId: "string",
      discordId: "string",
      name: "string",
    },
    message: (data) =>
      `Imported event ${data.name} from Discord (${data.eventId})`,
  },

  [AuditEventType.EVENT_UPDATED_FROM_DISCORD]: {
    type: AuditEventType.EVENT_UPDATED_FROM_DISCORD,
    app: AppId.Events,
    data: {
      eventId: "string",
      discordId: "string",
      name: "string",
    },
    message: (data) =>
      `Updated event ${data.name} from Discord (${data.eventId})`,
  },

  [AuditEventType.EVENT_DELETED_FROM_DISCORD]: {
    type: AuditEventType.EVENT_DELETED_FROM_DISCORD,
    app: AppId.Events,
    data: {
      eventIds: ["string"],
    },
    message: (data) =>
      `Deleted ${data.eventIds.length} event(s) cancelled on Discord`,
  },

  [AuditEventType.EVENT_PARTICIPANTS_SYNCED]: {
    type: AuditEventType.EVENT_PARTICIPANTS_SYNCED,
    app: AppId.Events,
    data: {
      eventId: "string",
      addedCount: 0,
      removedCount: 0,
    },
    message: (data) =>
      `Synced event participants from Discord: ${data.addedCount} added, ${data.removedCount} removed (${data.eventId})`,
  },

  [AuditEventType.EVENT_CREATED_IN_APP]: {
    type: AuditEventType.EVENT_CREATED_IN_APP,
    app: AppId.Events,
    data: {
      eventId: "string",
      name: "string",
    },
    message: (data) => `Event "${data.name}" created (event: ${data.eventId})`,
  },

  [AuditEventType.EVENT_UPDATED_IN_APP]: {
    type: AuditEventType.EVENT_UPDATED_IN_APP,
    app: AppId.Events,
    data: {
      eventId: "string",
      changedFields: ["string"],
    },
    message: (data) =>
      `Event updated: ${data.changedFields.join(", ")} (event: ${data.eventId})`,
  },

  [AuditEventType.EVENT_DELETED_IN_APP]: {
    type: AuditEventType.EVENT_DELETED_IN_APP,
    app: AppId.Events,
    data: {
      eventId: "string",
      name: "string",
    },
    message: (data) => `Event "${data.name}" deleted (event: ${data.eventId})`,
  },

  [AuditEventType.EVENT_VISIBILITY_UPDATED]: {
    type: AuditEventType.EVENT_VISIBILITY_UPDATED,
    app: AppId.Events,
    data: {
      eventId: "string",
      visibility: "string",
      roleIds: ["string"],
    },
    message: (data) =>
      `Event visibility set to ${data.visibility}${
        data.roleIds.length > 0 ? ` (roles: ${data.roleIds.join(", ")})` : ""
      } (event: ${data.eventId})`,
  },

  [AuditEventType.EVENT_PUBLISHED_TO_DISCORD]: {
    type: AuditEventType.EVENT_PUBLISHED_TO_DISCORD,
    app: AppId.Events,
    data: {
      eventId: "string",
      discordScheduledEventId: "string",
      discordChannelId: "string",
    },
    message: (data) =>
      `Event published to Discord as ${data.discordScheduledEventId} (${
        data.discordChannelId
          ? `channel ${data.discordChannelId}`
          : "external location"
      }) (event: ${data.eventId})`,
  },

  [AuditEventType.EVENT_UNPUBLISHED_FROM_DISCORD]: {
    type: AuditEventType.EVENT_UNPUBLISHED_FROM_DISCORD,
    app: AppId.Events,
    data: {
      eventId: "string",
      discordScheduledEventId: "string",
    },
    message: (data) =>
      `Event unpublished from Discord (${data.discordScheduledEventId}) (event: ${data.eventId})`,
  },

  [AuditEventType.EVENT_DISCORD_PUBLICATION_CLEARED]: {
    type: AuditEventType.EVENT_DISCORD_PUBLICATION_CLEARED,
    app: AppId.Events,
    data: {
      eventId: "string",
      discordScheduledEventId: "string",
    },
    message: (data) =>
      `Discord no longer knows the published event ${data.discordScheduledEventId}; publish state cleared (event: ${data.eventId})`,
  },

  [AuditEventType.EVENT_PARTICIPATION_SIGNED_UP]: {
    type: AuditEventType.EVENT_PARTICIPATION_SIGNED_UP,
    app: AppId.Events,
    data: {
      eventId: "string",
      citizenId: "string",
    },
    message: (data) =>
      `Citizen ${data.citizenId} signed up for event ${data.eventId}`,
  },

  [AuditEventType.EVENT_PARTICIPATION_COMMENT_UPDATED]: {
    type: AuditEventType.EVENT_PARTICIPATION_COMMENT_UPDATED,
    app: AppId.Events,
    data: {
      eventId: "string",
      citizenId: "string",
    },
    message: (data) =>
      `Citizen ${data.citizenId} updated their participation comment for event ${data.eventId}`,
  },

  [AuditEventType.EVENT_PARTICIPATION_CANCELLED]: {
    type: AuditEventType.EVENT_PARTICIPATION_CANCELLED,
    app: AppId.Events,
    data: {
      eventId: "string",
      citizenId: "string",
    },
    message: (data) =>
      `Citizen ${data.citizenId} cancelled their participation in event ${data.eventId}`,
  },

  [AuditEventType.EVENT_PARTICIPANT_ADDED_BY_MANAGER]: {
    type: AuditEventType.EVENT_PARTICIPANT_ADDED_BY_MANAGER,
    app: AppId.Events,
    data: {
      eventId: "string",
      citizenId: "string",
    },
    message: (data) =>
      `Citizen ${data.citizenId} was added as a participant to event ${data.eventId} by a manager`,
  },

  [AuditEventType.EVENT_PARTICIPANT_REMOVED_BY_MANAGER]: {
    type: AuditEventType.EVENT_PARTICIPANT_REMOVED_BY_MANAGER,
    app: AppId.Events,
    data: {
      eventId: "string",
      citizenId: "string",
    },
    message: (data) =>
      `Citizen ${data.citizenId} was removed as a participant from event ${data.eventId} by a manager`,
  },

  [AuditEventType.EVENT_PARTICIPANT_INVITED]: {
    type: AuditEventType.EVENT_PARTICIPANT_INVITED,
    app: AppId.Events,
    data: {
      eventId: "string",
      citizenId: "string",
      invitationId: "string",
    },
    message: (data) =>
      `Citizen ${data.citizenId} was invited to event ${data.eventId} by a manager (invitation: ${data.invitationId})`,
  },

  [AuditEventType.EVENT_INVITATION_ACCEPTED]: {
    type: AuditEventType.EVENT_INVITATION_ACCEPTED,
    app: AppId.Events,
    data: {
      eventId: "string",
      citizenId: "string",
      invitationId: "string",
    },
    message: (data) =>
      `Citizen ${data.citizenId} accepted the invitation to event ${data.eventId} (invitation: ${data.invitationId})`,
  },

  [AuditEventType.EVENT_INVITATION_DECLINED]: {
    type: AuditEventType.EVENT_INVITATION_DECLINED,
    app: AppId.Events,
    data: {
      eventId: "string",
      citizenId: "string",
      invitationId: "string",
    },
    message: (data) =>
      `Citizen ${data.citizenId} declined the invitation to event ${data.eventId} (invitation: ${data.invitationId})`,
  },

  [AuditEventType.EVENT_INVITATION_WITHDRAWN]: {
    type: AuditEventType.EVENT_INVITATION_WITHDRAWN,
    app: AppId.Events,
    data: {
      eventId: "string",
      citizenId: "string",
      invitationId: "string",
    },
    message: (data) =>
      `The invitation of citizen ${data.citizenId} to event ${data.eventId} was withdrawn (invitation: ${data.invitationId})`,
  },

  [AuditEventType.EVENT_APPLICATION_REQUIREMENT_CHANGED]: {
    type: AuditEventType.EVENT_APPLICATION_REQUIREMENT_CHANGED,
    app: AppId.Events,
    data: {
      eventId: "string",
      enabled: false,
    },
    message: (data) =>
      data.enabled
        ? `Event applications required (event: ${data.eventId})`
        : `Event applications no longer required (event: ${data.eventId})`,
  },

  [AuditEventType.EVENT_APPLICATION_CREATED]: {
    type: AuditEventType.EVENT_APPLICATION_CREATED,
    app: AppId.Events,
    data: {
      eventId: "string",
      citizenId: "string",
      applicationId: "string",
    },
    message: (data) =>
      `Citizen ${data.citizenId} applied for event ${data.eventId} (application: ${data.applicationId})`,
  },

  [AuditEventType.EVENT_APPLICATION_APPROVED]: {
    type: AuditEventType.EVENT_APPLICATION_APPROVED,
    app: AppId.Events,
    data: {
      eventId: "string",
      citizenId: "string",
      applicationId: "string",
    },
    message: (data) =>
      `The application of citizen ${data.citizenId} for event ${data.eventId} was approved (application: ${data.applicationId})`,
  },

  [AuditEventType.EVENT_APPLICATION_DECLINED]: {
    type: AuditEventType.EVENT_APPLICATION_DECLINED,
    app: AppId.Events,
    data: {
      eventId: "string",
      citizenId: "string",
      applicationId: "string",
    },
    message: (data) =>
      `The application of citizen ${data.citizenId} for event ${data.eventId} was declined (application: ${data.applicationId})`,
  },

  [AuditEventType.EVENT_APPLICATION_WITHDRAWN]: {
    type: AuditEventType.EVENT_APPLICATION_WITHDRAWN,
    app: AppId.Events,
    data: {
      eventId: "string",
      citizenId: "string",
      applicationId: "string",
    },
    message: (data) =>
      `The application of citizen ${data.citizenId} for event ${data.eventId} was withdrawn (application: ${data.applicationId})`,
  },

  [AuditEventType.CITIZENS_PER_ROLE_COUNTED]: {
    type: AuditEventType.CITIZENS_PER_ROLE_COUNTED,
    app: AppId.Statistics,
    data: {
      roleCount: 0,
    },
    message: (data) =>
      `Saved the citizen count statistic of ${data.roleCount} role(s)`,
  },

  [AuditEventType.SHIPS_PER_VARIANT_COUNTED]: {
    type: AuditEventType.SHIPS_PER_VARIANT_COUNTED,
    app: AppId.Statistics,
    data: {
      variantCount: 0,
    },
    message: (data) =>
      `Saved the ship count statistic of ${data.variantCount} variant(s)`,
  },

  [AuditEventType.UNIQUE_LOGINS_COUNTED]: {
    type: AuditEventType.UNIQUE_LOGINS_COUNTED,
    app: AppId.Statistics,
    data: {
      date: "string",
      count: 0,
    },
    message: (data) => `Counted ${data.count} unique login(s) on ${data.date}`,
  },

  [AuditEventType.MCP_USAGE_COUNTED]: {
    type: AuditEventType.MCP_USAGE_COUNTED,
    app: AppId.Statistics,
    data: {
      date: "string",
      count: 0,
    },
    message: (data) =>
      `Counted ${data.count} system log entries through the MCP server on ${data.date}`,
  },

  [AuditEventType.FLEET_VALUE_MEASURED]: {
    type: AuditEventType.FLEET_VALUE_MEASURED,
    app: AppId.Statistics,
    data: {
      date: "string",
      storeValueUsdCents: 0,
      inGameValueUsdCents: 0,
      unknownValueUsdCents: 0,
      storeValueAuec: 0,
      inGameValueAuec: 0,
      unknownValueAuec: 0,
    },
    message: (data) =>
      `Saved the fleet value statistic of ${data.date} (USD cents: store ${data.storeValueUsdCents}, in-game ${data.inGameValueUsdCents}, unknown ${data.unknownValueUsdCents}; aUEC: store ${data.storeValueAuec}, in-game ${data.inGameValueAuec}, unknown ${data.unknownValueAuec})`,
  },

  [AuditEventType.APP_FAVORITE_ADDED]: {
    type: AuditEventType.APP_FAVORITE_ADDED,
    app: SystemLogArea.Other,
    data: {
      appKey: "string",
      citizenId: "string",
    },
    message: (data) => `App saved as a favorite (${data.appKey})`,
  },

  [AuditEventType.APP_FAVORITE_REMOVED]: {
    type: AuditEventType.APP_FAVORITE_REMOVED,
    app: SystemLogArea.Other,
    data: {
      appKey: "string",
      citizenId: "string",
    },
    message: (data) => `App removed from favorites (${data.appKey})`,
  },

  [AuditEventType.CITIZEN_PROFILE_UPDATED]: {
    type: AuditEventType.CITIZEN_PROFILE_UPDATED,
    app: AppId.Account,
    data: {
      citizenId: "string",
      timezoneSet: true,
      birthdaySet: true,
    },
    message: (data) =>
      `Citizen ${data.citizenId} updated their profile (time zone ${data.timezoneSet ? "set" : "not set"}, birthday ${data.birthdaySet ? "set" : "not set"})`,
  },

  [AuditEventType.BIRTHDAY_GREETINGS_SENT]: {
    type: AuditEventType.BIRTHDAY_GREETINGS_SENT,
    app: SystemLogArea.Other,
    data: {
      citizenCount: 0,
    },
    message: (data) => `Sent ${data.citizenCount} birthday greeting(s)`,
  },

  [AuditEventType.NEW_YEAR_GREETINGS_SENT]: {
    type: AuditEventType.NEW_YEAR_GREETINGS_SENT,
    app: SystemLogArea.Other,
    data: {
      citizenCount: 0,
    },
    message: (data) => `Sent ${data.citizenCount} New Year greeting(s)`,
  },

  [AuditEventType.ONBOARDING_TASK_COMPLETED]: {
    type: AuditEventType.ONBOARDING_TASK_COMPLETED,
    app: SystemLogArea.Other,
    data: {
      citizenId: "string",
      taskKey: "string",
      completionMethod: "string",
    },
    message: (data) =>
      `Onboarding task ${data.taskKey} completed (${
        data.completionMethod === "SKIPPED"
          ? "marked as done manually"
          : "finished the tour"
      })`,
  },

  /** Deprecated: the old Log Analyzer upload wrote this type. Historical entries stay valid. */
  [AuditEventType.LOG_ANALYZER_ENTRIES_UPLOADED]: {
    type: AuditEventType.LOG_ANALYZER_ENTRIES_UPLOADED,
    app: AppId.LogAnalyzer,
    data: {
      citizenId: "string",
      entryCount: 0,
      newEntryCount: 0,
    },
    message: (data) =>
      `Citizen ${data.citizenId} uploaded ${data.entryCount} log analyzer entries (${data.newEntryCount} new)`,
  },

  [AuditEventType.SEASONAL_THEME_SETTINGS_UPDATED]: {
    type: AuditEventType.SEASONAL_THEME_SETTINGS_UPDATED,
    app: AppId.Account,
    data: {
      citizenId: "string",
      enabled: ["string"],
      disabled: [],
    },
    message: (data) =>
      `Citizen ${data.citizenId} updated their seasonal theme settings (switched on: ${
        data.enabled.join(", ") || "none"
      }, switched off: ${data.disabled.join(", ") || "none"})`,
  },

  [AuditEventType.CALENDAR_ENTRY_TYPE_SETTINGS_UPDATED]: {
    type: AuditEventType.CALENDAR_ENTRY_TYPE_SETTINGS_UPDATED,
    app: AppId.Calendar,
    data: {
      citizenId: "string",
      enabled: ["string"],
      disabled: [],
    },
    message: (data) =>
      `Citizen ${data.citizenId} updated their calendar entry types (switched on: ${
        data.enabled.join(", ") || "none"
      }, switched off: ${data.disabled.join(", ") || "none"})`,
  },

  [AuditEventType.ASSUME_USER_STARTED]: {
    type: AuditEventType.ASSUME_USER_STARTED,
    app: AppId.Iam,
    data: {
      assumedUserId: "string",
      assumedUserName: "string",
    },
    message: (data) =>
      `Admin started to assume user ${data.assumedUserName ?? data.assumedUserId}`,
  },

  [AuditEventType.ASSUME_USER_ENDED]: {
    type: AuditEventType.ASSUME_USER_ENDED,
    app: AppId.Iam,
    data: {
      assumedUserId: "string",
      assumedUserName: "string",
    },
    message: (data) =>
      `Admin stopped to assume user ${data.assumedUserName ?? data.assumedUserId}`,
  },

  [AuditEventType.READ_MARKER_CREATED]: {
    type: AuditEventType.READ_MARKER_CREATED,
    app: SystemLogArea.Other,
    data: {
      citizenId: "string",
      subject: ReadMarkerSubject.Task,
      subjectId: "string",
    },
    message: (data) => `Marked ${data.subject} as read (${data.subjectId})`,
  },

  [AuditEventType.CITIZEN_WELCOMED]: {
    type: AuditEventType.CITIZEN_WELCOMED,
    app: SystemLogArea.Other,
    data: {
      citizenId: "string",
    },
    message: (data) =>
      `Welcomed citizen ${data.citizenId} on their first visit with access to the app`,
  },

  [AuditEventType.OAUTH_GRANT_CREATED]: {
    type: AuditEventType.OAUTH_GRANT_CREATED,
    app: AppId.AiAgents,
    data: {
      grantId: "string",
      clientId: "string",
      clientName: "string",
    },
    message: (data) =>
      `OAuth client ${data.clientName} connected (${data.clientId}, grant ${data.grantId})`,
  },

  [AuditEventType.OAUTH_GRANT_REVOKED]: {
    type: AuditEventType.OAUTH_GRANT_REVOKED,
    app: AppId.AiAgents,
    data: {
      grantId: "string",
      clientId: "string",
    },
    message: (data) =>
      `OAuth client disconnected (${data.clientId}, grant ${data.grantId})`,
  },

  [AuditEventType.OAUTH_GRANT_ADMIN_MODE_UPDATED]: {
    type: AuditEventType.OAUTH_GRANT_ADMIN_MODE_UPDATED,
    app: AppId.AiAgents,
    data: {
      grantId: "string",
      clientId: "string",
      enabled: true,
    },
    message: (data) =>
      `Admin mode ${data.enabled ? "enabled" : "disabled"} for OAuth client ${data.clientId} (grant ${data.grantId})`,
  },

  [AuditEventType.MCP_TOOL_SETTING_UPDATED]: {
    type: AuditEventType.MCP_TOOL_SETTING_UPDATED,
    app: AppId.AiAgents,
    data: {
      toolName: "string",
      enabled: true,
    },
    message: (data) =>
      `MCP tool ${data.toolName} ${data.enabled ? "enabled" : "disabled"}`,
  },

  [AuditEventType.OAUTH_RECORDS_PURGED]: {
    type: AuditEventType.OAUTH_RECORDS_PURGED,
    app: AppId.AiAgents,
    data: {
      authorizationCodeCount: 0,
      refreshTokenCount: 0,
      grantCount: 0,
      clientMetadataCount: 0,
    },
    message: (data) =>
      `Deleted ${data.authorizationCodeCount} expired OAuth authorization code(s), ${data.refreshTokenCount} expired OAuth refresh token(s), ${data.grantCount} OAuth grant(s) without a token and ${data.clientMetadataCount} expired OAuth client metadata document(s)`,
  },

  [AuditEventType.OAUTH_RECORDS_PURGED_V2]: {
    type: AuditEventType.OAUTH_RECORDS_PURGED_V2,
    app: AppId.AiAgents,
    data: { recordCount: 0, grantCount: 0 },
    message: (data) =>
      `Deleted ${data.recordCount} expired OAuth record(s) and ${data.grantCount} OAuth grant(s) without a token`,
  },

  [AuditEventType.MANUAL_NOTIFICATION_CREATED]: {
    type: AuditEventType.MANUAL_NOTIFICATION_CREATED,
    app: AppId.ManualNotifications,
    data: {
      manualNotificationId: "string",
      title: "string",
      receiverCitizenIds: ["string"],
      receiverRoleIds: ["string"],
    },
    message: (data) => `Manual notification "${data.title}" sent`,
  },

  [AuditEventType.OAUTH_GRANT_CREATED_V2]: {
    type: AuditEventType.OAUTH_GRANT_CREATED_V2,
    app: AppId.AiAgents,
    data: {
      grantId: "string",
      clientId: "string",
      clientName: "string",
      customName: "string",
      disabledToolNames: ["string"],
    },
    message: (data) =>
      `OAuth client ${data.clientName} connected (${data.clientId}, grant ${data.grantId})${data.customName ? ` as ${data.customName}` : ""}${data.disabledToolNames.length > 0 ? ` with ${data.disabledToolNames.length} disabled MCP tool(s)` : ""}`,
  },

  [AuditEventType.OAUTH_GRANT_CREATED_V3]: {
    type: AuditEventType.OAUTH_GRANT_CREATED_V3,
    app: AppId.AiAgents,
    data: {
      grantId: "string",
      clientId: "string",
      clientName: "string",
      customName: "string",
      disabledToolNames: ["string"],
      disabledToolGroups: ["string"],
    },
    message: (data) =>
      `OAuth client ${data.clientName} connected (${data.clientId}, grant ${data.grantId})${data.customName ? ` as ${data.customName}` : ""}${data.disabledToolNames.length + data.disabledToolGroups.length > 0 ? ` with ${data.disabledToolNames.length} disabled MCP tool(s) and ${data.disabledToolGroups.length} disabled tool group(s)` : ""}`,
  },

  [AuditEventType.OAUTH_GRANT_RENAMED]: {
    type: AuditEventType.OAUTH_GRANT_RENAMED,
    app: AppId.AiAgents,
    data: {
      grantId: "string",
      clientId: "string",
      customName: "string",
    },
    message: (data) =>
      data.customName
        ? `OAuth client renamed to ${data.customName} (${data.clientId}, grant ${data.grantId})`
        : `Own name of OAuth client removed (${data.clientId}, grant ${data.grantId})`,
  },

  [AuditEventType.MCP_TOOL_SETTING_UPDATED_V2]: {
    type: AuditEventType.MCP_TOOL_SETTING_UPDATED_V2,
    app: AppId.AiAgents,
    data: {
      grantId: "string",
      clientId: "string",
      toolName: "string",
      enabled: true,
    },
    message: (data) =>
      `MCP tool ${data.toolName} ${data.enabled ? "enabled" : "disabled"} for OAuth client ${data.clientId} (grant ${data.grantId})`,
  },

  [AuditEventType.READ_MARKERS_CREATED]: {
    type: AuditEventType.READ_MARKERS_CREATED,
    app: SystemLogArea.Other,
    data: {
      citizenId: "string",
      markers: [{ subject: ReadMarkerSubject.Task, subjectId: "string" }],
    },
    message: (data) =>
      `Marked ${data.markers.length} item(s) as read: ${data.markers.map((marker) => `${marker.subject} ${marker.subjectId}`).join(", ")}`,
  },

  [AuditEventType.ROLE_TAG_CREATED]: {
    type: AuditEventType.ROLE_TAG_CREATED,
    app: AppId.Iam,
    data: {
      tagId: "string",
      name: "string",
      description: null,
    },
    message: (data) => `Role tag created: "${data.name}" (${data.tagId})`,
  },

  [AuditEventType.ROLE_TAG_UPDATED]: {
    type: AuditEventType.ROLE_TAG_UPDATED,
    app: AppId.Iam,
    data: {
      tagId: "string",
      previousName: "string",
      newName: "string",
      previousDescription: null,
      newDescription: null,
    },
    message: (data) =>
      `Role tag updated: "${data.previousName}" → "${data.newName}" (${data.tagId})`,
  },

  [AuditEventType.ROLE_TAG_DELETED]: {
    type: AuditEventType.ROLE_TAG_DELETED,
    app: AppId.Iam,
    data: {
      tagId: "string",
      name: "string",
      roleIds: ["string"],
    },
    message: (data) =>
      `Role tag deleted: "${data.name}" (${data.tagId}), removed from ${data.roleIds.length} role(s)`,
  },

  [AuditEventType.ROLE_TAG_ASSIGNMENTS_UPDATED]: {
    type: AuditEventType.ROLE_TAG_ASSIGNMENTS_UPDATED,
    app: AppId.Iam,
    data: {
      added: [{ roleId: "string", tagId: "string" }],
      removed: [{ roleId: "string", tagId: "string" }],
    },
    message: (data) =>
      `Role tags updated: ${data.added.length} link(s) added, ${data.removed.length} link(s) removed`,
  },

  [AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED]: {
    type: AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED,
    app: SystemLogArea.RemoteControlProgram,
    data: {
      grantId: "string",
      ownerCitizenId: "string",
      granteeKind: GranteeKind.citizen,
      granteeCitizenId: "string",
      granteeRoleId: null,
      capabilityIds: [CapabilityId.LogEntries],
      operations: [GrantOperation.Read],
      startsAt: new Date(),
      endsAt: null,
    },
    message: (data) =>
      `Citizen ${data.ownerCitizenId} shared ${data.capabilityIds.join(", ")} (${formatShareGrantOperations(data.operations)}) with ${formatShareGrantGrantee({ ...data, granteeRoleIds: [data.granteeRoleId] })} (grant ${data.grantId})`,
  },

  [AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V2]: {
    type: AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V2,
    app: SystemLogArea.RemoteControlProgram,
    data: {
      grantId: "string",
      ownerCitizenId: "string",
      granteeKind: GranteeKind.role,
      granteeCitizenId: null,
      granteeRoleIds: ["string"],
      capabilityIds: [CapabilityId.LogEntries],
      operations: [GrantOperation.Read],
      startsAt: new Date(),
      endsAt: null,
    },
    message: (data) =>
      `Citizen ${data.ownerCitizenId} shared ${data.capabilityIds.join(", ")} (${formatShareGrantOperations(data.operations)}) with ${formatShareGrantGrantee(data)} (grant ${data.grantId})`,
  },

  [AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V3]: {
    type: AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V3,
    app: SystemLogArea.RemoteControlProgram,
    data: {
      grantId: "string",
      ownerCitizenId: "string",
      granteeKind: GranteeKind.event_participants,
      granteeCitizenId: null,
      granteeRoleIds: [],
      granteeEventId: "string",
      capabilityIds: [CapabilityId.ShipStatus],
      operations: [GrantOperation.Read],
      startsAt: new Date(),
      endsAt: new Date(),
    },
    message: (data) =>
      `Citizen ${data.ownerCitizenId} shared ${data.capabilityIds.join(", ")} (${formatShareGrantOperations(data.operations)}) with ${formatShareGrantGrantee(data)} (grant ${data.grantId})`,
  },

  [AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V4]: {
    type: AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V4,
    app: SystemLogArea.RemoteControlProgram,
    data: {
      grantId: "string",
      ownerCitizenId: "string",
      granteeKind: GranteeKind.citizen,
      granteeCitizenId: "string",
      granteeRoleIds: [],
      granteeEventId: null,
      capabilityIds: [CapabilityId.GameActions],
      operations: [GrantOperation.Request],
      actionNames: ["v_lights_on"],
      startsAt: new Date(),
      endsAt: new Date(),
    },
    message: (data) =>
      `Citizen ${data.ownerCitizenId} shared ${data.capabilityIds.join(", ")} (${formatShareGrantOperations(data.operations)}${formatShareGrantActionCount(data.actionNames)}) with ${formatShareGrantGrantee(data)} (grant ${data.grantId})`,
  },

  [AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V5]: {
    type: AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_CREATED_V5,
    app: SystemLogArea.RemoteControlProgram,
    data: {
      grantId: "string",
      ownerCitizenId: "string",
      granteeKind: GranteeKind.role,
      granteeCitizenId: null,
      granteeRoleIds: ["string"],
      granteeEventId: null,
      excludedCitizenIds: ["string"],
      capabilityIds: [CapabilityId.GameActions],
      operations: [GrantOperation.Request],
      actionNames: ["v_lights_on"],
      startsAt: new Date(),
      endsAt: new Date(),
    },
    message: (data) =>
      `Citizen ${data.ownerCitizenId} shared ${data.capabilityIds.join(", ")} (${formatShareGrantOperations(data.operations)}${formatShareGrantActionCount(data.actionNames)}) with ${formatShareGrantGrantee(data)} (grant ${data.grantId})`,
  },

  [AuditEventType.REMOTE_CONTROL_PROGRAM_ACTION_REQUEST_COMPLETED]: {
    type: AuditEventType.REMOTE_CONTROL_PROGRAM_ACTION_REQUEST_COMPLETED,
    app: SystemLogArea.RemoteControlProgram,
    data: {
      actionRequestId: "string",
      requestId: "string",
      ownerCitizenId: "string",
      requesterCitizenId: "string",
      requesterKind: ActionRequesterKind.Person,
      runtimeId: "string",
      capabilityId: CapabilityId.GameActions,
      capabilityVersion: 1,
      actionName: "v_lights_on",
      holdMilliseconds: null,
      result: ActionResult.Applied,
      reason: null,
      requestedAt: new Date(),
      completedAt: new Date(),
    },
    message: (data) =>
      `Citizen ${data.requesterCitizenId} requested the action ${data.actionName} of citizen ${data.ownerCitizenId}${data.holdMilliseconds === null ? "" : ` (hold ${data.holdMilliseconds} ms)`}: ${data.result}${data.reason === null ? "" : ` (${data.reason})`} (request ${data.requestId})`,
  },

  [AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_UPDATED]: {
    type: AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_UPDATED,
    app: SystemLogArea.RemoteControlProgram,
    data: {
      grantId: "string",
      ownerCitizenId: "string",
      operations: [GrantOperation.Read],
      previousGranteeKind: GranteeKind.everyone,
      granteeKind: GranteeKind.citizen,
      previousGranteeCitizenId: null,
      granteeCitizenId: "string",
      previousGranteeRoleIds: [],
      granteeRoleIds: [],
      previousGranteeEventId: null,
      granteeEventId: null,
      previousCapabilityIds: [CapabilityId.PlayerStatus],
      capabilityIds: [CapabilityId.PlayerStatus],
      previousActionNames: [],
      actionNames: [],
      previousStartsAt: new Date(),
      startsAt: new Date(),
      previousEndsAt: null,
      endsAt: new Date(),
    },
    message: (data) =>
      `Citizen ${data.ownerCitizenId} changed the grant ${data.grantId}: shares now ${data.capabilityIds.join(", ")} (${formatShareGrantOperations(data.operations)}${formatShareGrantActionCount(data.actionNames)}) with ${formatShareGrantGrantee(data)}`,
  },

  [AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_UPDATED_V2]: {
    type: AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_UPDATED_V2,
    app: SystemLogArea.RemoteControlProgram,
    data: {
      grantId: "string",
      ownerCitizenId: "string",
      operations: [GrantOperation.Read],
      previousGranteeKind: GranteeKind.everyone,
      granteeKind: GranteeKind.citizen,
      previousGranteeCitizenId: null,
      granteeCitizenId: "string",
      previousGranteeRoleIds: [],
      granteeRoleIds: [],
      previousGranteeEventId: null,
      granteeEventId: null,
      previousExcludedCitizenIds: ["string"],
      excludedCitizenIds: [],
      previousCapabilityIds: [CapabilityId.PlayerStatus],
      capabilityIds: [CapabilityId.PlayerStatus],
      previousActionNames: [],
      actionNames: [],
      previousStartsAt: new Date(),
      startsAt: new Date(),
      previousEndsAt: null,
      endsAt: new Date(),
    },
    message: (data) =>
      `Citizen ${data.ownerCitizenId} changed the grant ${data.grantId}: shares now ${data.capabilityIds.join(", ")} (${formatShareGrantOperations(data.operations)}${formatShareGrantActionCount(data.actionNames)}) with ${formatShareGrantGrantee(data)}`,
  },

  [AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_REVOKED]: {
    type: AuditEventType.REMOTE_CONTROL_PROGRAM_SHARE_GRANT_REVOKED,
    app: SystemLogArea.RemoteControlProgram,
    data: {
      grantId: "string",
      ownerCitizenId: "string",
    },
    message: (data) =>
      `Share grant ${data.grantId} of citizen ${data.ownerCitizenId} revoked`,
  },

  [AuditEventType.REMOTE_CONTROL_PROGRAM_FEED_ENTRIES_UPLOADED]: {
    type: AuditEventType.REMOTE_CONTROL_PROGRAM_FEED_ENTRIES_UPLOADED,
    app: SystemLogArea.RemoteControlProgram,
    data: {
      ownerCitizenId: "string",
      runtimeId: "string",
      capabilityId: CapabilityId.LogEntries,
      newEntryCount: 0,
      duplicateEntryCount: 0,
      refusedEntryCount: 0,
      periodStartedAt: new Date(),
      periodEndedAt: new Date(),
    },
    message: (data) =>
      `Runtime ${data.runtimeId} of citizen ${data.ownerCitizenId} uploaded ${data.capabilityId} entries (${data.newEntryCount} new, ${data.duplicateEntryCount} duplicate, ${data.refusedEntryCount} refused)`,
  },

  [AuditEventType.CURRENT_USER_READ]: {
    type: AuditEventType.CURRENT_USER_READ,
    app: AppId.Account,
    data: { arguments: {} },
    message: (data) => toReadMessage("Current user read", data),
  },

  [AuditEventType.USER_READ]: {
    type: AuditEventType.USER_READ,
    app: AppId.Iam,
    data: { arguments: {} },
    message: (data) => toReadMessage("User read", data),
  },

  [AuditEventType.USERS_LISTED]: {
    type: AuditEventType.USERS_LISTED,
    app: AppId.Iam,
    data: { arguments: {} },
    message: (data) => toReadMessage("Users listed", data),
  },

  [AuditEventType.CITIZEN_READ]: {
    type: AuditEventType.CITIZEN_READ,
    app: AppId.Spynet,
    data: { arguments: {} },
    message: (data) => toReadMessage("Citizen read", data),
  },

  [AuditEventType.ORGANIZATION_READ]: {
    type: AuditEventType.ORGANIZATION_READ,
    app: AppId.Spynet,
    data: { arguments: {} },
    message: (data) => toReadMessage("Organization read", data),
  },

  [AuditEventType.CITIZEN_NOTES_LISTED]: {
    type: AuditEventType.CITIZEN_NOTES_LISTED,
    app: AppId.Spynet,
    data: { arguments: {} },
    message: (data) => toReadMessage("Citizen notes listed", data),
  },

  [AuditEventType.CITIZENS_LISTED]: {
    type: AuditEventType.CITIZENS_LISTED,
    app: AppId.Spynet,
    data: { arguments: {} },
    message: (data) => toReadMessage("Citizens listed", data),
  },

  [AuditEventType.CITIZENS_AND_ORGANIZATIONS_SEARCHED]: {
    type: AuditEventType.CITIZENS_AND_ORGANIZATIONS_SEARCHED,
    app: AppId.Spynet,
    data: { arguments: {} },
    message: (data) =>
      toReadMessage("Citizens and organizations searched", data),
  },

  [AuditEventType.ROLE_READ]: {
    type: AuditEventType.ROLE_READ,
    app: AppId.Iam,
    data: { arguments: {} },
    message: (data) => toReadMessage("Role read", data),
  },

  [AuditEventType.ROLES_LISTED]: {
    type: AuditEventType.ROLES_LISTED,
    app: AppId.Iam,
    data: { arguments: {} },
    message: (data) => toReadMessage("Roles listed", data),
  },

  [AuditEventType.ROLE_TAGS_LISTED]: {
    type: AuditEventType.ROLE_TAGS_LISTED,
    app: AppId.Iam,
    data: { arguments: {} },
    message: (data) => toReadMessage("Role tags listed", data),
  },

  [AuditEventType.PERMISSION_CATALOG_READ]: {
    type: AuditEventType.PERMISSION_CATALOG_READ,
    app: AppId.Iam,
    data: { arguments: {} },
    message: (data) => toReadMessage("Permission catalog read", data),
  },

  [AuditEventType.PENALTY_ENTRIES_LISTED]: {
    type: AuditEventType.PENALTY_ENTRIES_LISTED,
    app: AppId.PenaltyPoints,
    data: { arguments: {} },
    message: (data) => toReadMessage("Penalty entries listed", data),
  },

  [AuditEventType.OWN_SHIPS_LISTED]: {
    type: AuditEventType.OWN_SHIPS_LISTED,
    app: AppId.Fleet,
    data: { arguments: {} },
    message: (data) => toReadMessage("Own ships listed", data),
  },

  [AuditEventType.ORGANIZATION_FLEET_LISTED]: {
    type: AuditEventType.ORGANIZATION_FLEET_LISTED,
    app: AppId.Fleet,
    data: { arguments: {} },
    message: (data) => toReadMessage("Organization fleet listed", data),
  },

  [AuditEventType.SHIP_VARIANTS_SEARCHED]: {
    type: AuditEventType.SHIP_VARIANTS_SEARCHED,
    app: AppId.Fleet,
    data: { arguments: {} },
    message: (data) => toReadMessage("Ship variants searched", data),
  },

  [AuditEventType.SHIP_VARIANT_READ]: {
    type: AuditEventType.SHIP_VARIANT_READ,
    app: AppId.Fleet,
    data: { arguments: {} },
    message: (data) => toReadMessage("Ship variant read", data),
  },

  [AuditEventType.SHIP_MANUFACTURERS_LISTED]: {
    type: AuditEventType.SHIP_MANUFACTURERS_LISTED,
    app: AppId.Fleet,
    data: { arguments: {} },
    message: (data) => toReadMessage("Ship manufacturers listed", data),
  },

  [AuditEventType.WIKI_PAGE_READ]: {
    type: AuditEventType.WIKI_PAGE_READ,
    app: AppId.Wiki,
    data: { arguments: {} },
    message: (data) => toReadMessage("Wiki page read", data),
  },

  [AuditEventType.WIKI_PAGES_LISTED]: {
    type: AuditEventType.WIKI_PAGES_LISTED,
    app: AppId.Wiki,
    data: { arguments: {} },
    message: (data) => toReadMessage("Wiki pages listed", data),
  },

  [AuditEventType.WIKI_SEARCHED]: {
    type: AuditEventType.WIKI_SEARCHED,
    app: AppId.Wiki,
    data: { arguments: {} },
    message: (data) => toReadMessage("Wiki searched", data),
  },

  [AuditEventType.EVENT_READ]: {
    type: AuditEventType.EVENT_READ,
    app: AppId.Events,
    data: { arguments: {} },
    message: (data) => toReadMessage("Event read", data),
  },

  [AuditEventType.EVENTS_LISTED]: {
    type: AuditEventType.EVENTS_LISTED,
    app: AppId.Events,
    data: { arguments: {} },
    message: (data) => toReadMessage("Events listed", data),
  },

  [AuditEventType.EVENT_LINEUP_READ]: {
    type: AuditEventType.EVENT_LINEUP_READ,
    app: AppId.Events,
    data: { arguments: {} },
    message: (data) => toReadMessage("Event lineup read", data),
  },

  [AuditEventType.TASK_READ]: {
    type: AuditEventType.TASK_READ,
    app: AppId.Tasks,
    data: { arguments: {} },
    message: (data) => toReadMessage("Task read", data),
  },

  [AuditEventType.TASKS_LISTED]: {
    type: AuditEventType.TASKS_LISTED,
    app: AppId.Tasks,
    data: { arguments: {} },
    message: (data) => toReadMessage("Tasks listed", data),
  },

  [AuditEventType.MANUAL_NOTIFICATIONS_LISTED]: {
    type: AuditEventType.MANUAL_NOTIFICATIONS_LISTED,
    app: AppId.ManualNotifications,
    data: { arguments: {} },
    message: (data) => toReadMessage("Manual notifications listed", data),
  },

  [AuditEventType.OWN_NOTIFICATIONS_LISTED]: {
    type: AuditEventType.OWN_NOTIFICATIONS_LISTED,
    app: SystemLogArea.Notifications,
    data: { arguments: {} },
    message: (data) => toReadMessage("Own notifications listed", data),
  },

  [AuditEventType.CHANGELOG_ENTRIES_LISTED]: {
    type: AuditEventType.CHANGELOG_ENTRIES_LISTED,
    app: AppId.Changelog,
    data: { arguments: {} },
    message: (data) => toReadMessage("Changelog entries listed", data),
  },

  [AuditEventType.AUDIT_EVENTS_LISTED]: {
    type: AuditEventType.AUDIT_EVENTS_LISTED,
    app: AppId.SystemLog,
    data: { arguments: {} },
    message: (data) => toReadMessage("System log listed", data),
  },

  [AuditEventType.STATISTICS_LISTED]: {
    type: AuditEventType.STATISTICS_LISTED,
    app: AppId.Statistics,
    data: { arguments: {} },
    message: (data) => toReadMessage("Statistics listed", data),
  },

  [AuditEventType.STATISTIC_READ]: {
    type: AuditEventType.STATISTIC_READ,
    app: AppId.Statistics,
    data: { arguments: {} },
    message: (data) => toReadMessage("Statistic read", data),
  },

  [AuditEventType.GAME_MFD_DASHBOARD_CREATED]: {
    type: AuditEventType.GAME_MFD_DASHBOARD_CREATED,
    app: AppId.GameMfd,
    data: {
      dashboardId: "string",
      name: "string",
    },
    message: (data) =>
      `Game MFD dashboard "${data.name}" created (${data.dashboardId})`,
  },

  [AuditEventType.GAME_MFD_DASHBOARD_UPDATED]: {
    type: AuditEventType.GAME_MFD_DASHBOARD_UPDATED,
    app: AppId.GameMfd,
    data: {
      dashboardId: "string",
      previousName: "string",
      name: "string",
    },
    message: (data) =>
      data.name === data.previousName
        ? `Game MFD dashboard "${data.name}" updated (${data.dashboardId})`
        : `Game MFD dashboard "${data.previousName}" updated and renamed to "${data.name}" (${data.dashboardId})`,
  },

  [AuditEventType.GAME_MFD_DASHBOARD_DUPLICATED]: {
    type: AuditEventType.GAME_MFD_DASHBOARD_DUPLICATED,
    app: AppId.GameMfd,
    data: {
      dashboardId: "string",
      name: "string",
      sourceDashboardId: "string",
      sourceName: "string",
    },
    message: (data) =>
      `Game MFD dashboard "${data.sourceName}" (${data.sourceDashboardId}) duplicated as "${data.name}" (${data.dashboardId})`,
  },

  [AuditEventType.GAME_MFD_DASHBOARD_DELETED]: {
    type: AuditEventType.GAME_MFD_DASHBOARD_DELETED,
    app: AppId.GameMfd,
    data: {
      dashboardId: "string",
      name: "string",
    },
    message: (data) =>
      `Game MFD dashboard "${data.name}" deleted (${data.dashboardId})`,
  },

  [AuditEventType.GAME_PATCH_CREATED]: {
    type: AuditEventType.GAME_PATCH_CREATED,
    app: SystemLogArea.Other,
    data: {
      gamePatchId: "string",
      version: "4.10.3",
      name: "Vanduul Incursion",
      releasedAt: new Date(),
      isWipe: false,
    },
    message: (data) =>
      `Game patch created: ${formatGamePatch(data)} (${data.gamePatchId})`,
  },

  [AuditEventType.GAME_PATCH_UPDATED]: {
    type: AuditEventType.GAME_PATCH_UPDATED,
    app: SystemLogArea.Other,
    data: {
      gamePatchId: "string",
      previousVersion: "4.10.3",
      newVersion: "4.10.3",
      previousName: null,
      newName: "Vanduul Incursion",
      previousReleasedAt: new Date(),
      newReleasedAt: new Date(),
      previousIsWipe: false,
      newIsWipe: false,
    },
    message: (data) =>
      `Game patch updated: ${data.previousVersion} → ${data.newVersion} (${data.gamePatchId})`,
  },

  [AuditEventType.GAME_PATCH_DELETED]: {
    type: AuditEventType.GAME_PATCH_DELETED,
    app: SystemLogArea.Other,
    data: {
      gamePatchId: "string",
      version: "4.10.3",
      name: "Vanduul Incursion",
      releasedAt: new Date(),
      isWipe: false,
    },
    message: (data) =>
      `Game patch deleted: ${formatGamePatch(data)} (${data.gamePatchId})`,
  },

  [AuditEventType.EXTERNAL_APP_CREATED]: {
    type: AuditEventType.EXTERNAL_APP_CREATED,
    app: SystemLogArea.Other,
    data: {
      externalAppId: "string",
      externalApp: EXTERNAL_APP_EXAMPLE,
    },
    message: (data) =>
      `External app "${data.externalApp.name}" created (${data.externalAppId})`,
  },

  [AuditEventType.EXTERNAL_APP_UPDATED]: {
    type: AuditEventType.EXTERNAL_APP_UPDATED,
    app: SystemLogArea.Other,
    data: {
      externalAppId: "string",
      previousExternalApp: EXTERNAL_APP_EXAMPLE,
      newExternalApp: { ...EXTERNAL_APP_EXAMPLE, isFeatured: true },
    },
    message: (data) =>
      `External app "${data.newExternalApp.name}" updated: ${formatChangedExternalAppFields(data.previousExternalApp, data.newExternalApp)} (${data.externalAppId})`,
  },

  [AuditEventType.EXTERNAL_APP_DELETED]: {
    type: AuditEventType.EXTERNAL_APP_DELETED,
    app: SystemLogArea.Other,
    data: {
      externalAppId: "string",
      externalApp: EXTERNAL_APP_EXAMPLE,
      grants: [],
    },
    message: (data) =>
      `External app "${data.externalApp.name}" deleted (${data.externalAppId})`,
  },

  [AuditEventType.SETTING_UPDATED]: {
    type: AuditEventType.SETTING_UPDATED,
    app: SystemLogArea.Settings,
    data: {
      key: "notifications.web_push.event_created",
      scope: SettingScope.Citizen,
      citizenId: "string",
      oauthGrantId: null,
      oauthClientId: null,
      oldValue: true,
      newValue: false,
    },
    message: (data) =>
      `Setting ${data.key}${formatSettingOwner(data)} changed from ${JSON.stringify(data.oldValue)} to ${JSON.stringify(data.newValue)}`,
  },

  [AuditEventType.FAVORITE_UPDATED]: {
    type: AuditEventType.FAVORITE_UPDATED,
    app: SystemLogArea.Other,
    data: {
      citizenId: "string",
      subject: FavoriteSubject.WikiPage,
      subjectId: "string",
      isFavorite: true,
    },
    message: (data) =>
      data.isFavorite
        ? `Saved ${data.subject} as a favorite (${data.subjectId})`
        : `Removed ${data.subject} from the favorites (${data.subjectId})`,
  },

  [AuditEventType.GAME_PATCHES_LISTED]: {
    type: AuditEventType.GAME_PATCHES_LISTED,
    app: SystemLogArea.Other,
    data: { arguments: {} },
    message: (data) => toReadMessage("Game patches listed", data),
  },

  [AuditEventType.EXTERNAL_APPS_LISTED]: {
    type: AuditEventType.EXTERNAL_APPS_LISTED,
    app: SystemLogArea.Other,
    data: { arguments: {} },
    message: (data) => toReadMessage("External apps listed", data),
  },

  [AuditEventType.GAME_MFD_DASHBOARDS_LISTED]: {
    type: AuditEventType.GAME_MFD_DASHBOARDS_LISTED,
    app: AppId.GameMfd,
    data: { arguments: {} },
    message: (data) => toReadMessage("Game MFD dashboards listed", data),
  },

  [AuditEventType.GAME_MFD_DASHBOARD_READ]: {
    type: AuditEventType.GAME_MFD_DASHBOARD_READ,
    app: AppId.GameMfd,
    data: { arguments: {} },
    message: (data) => toReadMessage("Game MFD dashboard read", data),
  },

  [AuditEventType.GAME_MFD_CATALOG_READ]: {
    type: AuditEventType.GAME_MFD_CATALOG_READ,
    app: AppId.GameMfd,
    data: { arguments: {} },
    message: (data) => toReadMessage("Game MFD catalog read", data),
  },

  [AuditEventType.CONTENT_SEARCHED]: {
    type: AuditEventType.CONTENT_SEARCHED,
    app: SystemLogArea.Search,
    data: { arguments: {} },
    message: (data) => toReadMessage("Content searched", data),
  },
};
