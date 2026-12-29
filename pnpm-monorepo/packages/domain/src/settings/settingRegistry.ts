import * as z from "zod";
import { AppId } from "../apps/appId.js";
import {
  CALENDAR_ENTRY_TYPES,
  type CalendarEntryType,
} from "../calendar/calendarEntryType.js";
import { MAX_HUMAN_RESOURCES_ROLES } from "../iam/humanResourcesRoles.js";
import { NOTIFICATION_KINDS_WITH_SETTING } from "../notifications/notificationDefinitions.js";
import type { NotificationKind } from "../notifications/notificationKind.js";
import { RECORD_ID_PATTERN } from "../recordId.js";
import { SeasonalEventKey } from "../seasonal/seasonalCalendar.js";
import {
  MAXIMUM_WIKI_FEATURED_PAGES,
  MAXIMUM_WIKI_IFRAME_ALLOWLIST_ENTRIES,
  WIKI_HOSTNAME_PATTERN,
  WIKI_PAGE_LINK_TEXTS,
  WikiPageLinkKey,
} from "../wiki/wikiSettings.js";
import {
  SettingInputType,
  SettingReference,
  SettingScope,
  type SettingDefinition,
  type SettingFamilyDefinition,
  type SettingFamilyMembers,
  type SettingInput,
  type SettingValue,
} from "./settingTypes.js";

/**
 * The keys of the settings with one key. The database, the MCP tools and the
 * audit events store the keys, thus a value must never change: lowercase
 * snake_case segments with dots.
 */
export enum SettingKey {
  InboxAutoOpen = "notifications.inbox_auto_open",
  HumanResourcesRoleIds = "iam.human_resources_role_ids",
  AuecConversionRate = "silc.auec_conversion_rate",
  WikiFeaturedPageIds = "wiki.featured_page_ids",
  WikiDashboardPageId = "wiki.dashboard_page_id",
  WikiIframeAllowlist = "wiki.iframe_allowlist",
}

/**
 * The key families: the key of a member is the family, a dot and the segment
 * of the member (see `getSettingFamilyKey()`). The same rules as for
 * `SettingKey` apply.
 */
export enum SettingFamily {
  WebPushNotification = "notifications.web_push",
  CalendarEntryType = "calendar.entry_types",
  SeasonalTheme = "seasonal.themes",
  McpTool = "mcp.tools",
  /** Also for the tools that the group gets later */
  McpToolGroup = "mcp.tool_groups",
  WikiPageLink = "wiki.page_links",
}

/** The member type of each family */
export interface SettingFamilyMemberTypes {
  [SettingFamily.WebPushNotification]: NotificationKind;
  [SettingFamily.CalendarEntryType]: CalendarEntryType;
  [SettingFamily.SeasonalTheme]: SeasonalEventKey;
  [SettingFamily.McpTool]: string;
  [SettingFamily.McpToolGroup]: string;
  [SettingFamily.WikiPageLink]: WikiPageLinkKey;
}

/** The longest key. The input schemas use it as their limit. */
export const MAXIMUM_SETTING_KEY_LENGTH = 100;

/** A key segment has an underscore instead of a dash, see `SettingKey` */
const toKeySegment = (member: string) => member.replaceAll("-", "_");

const toFamilyKey = (family: SettingFamily, member: string) =>
  `${family}.${toKeySegment(member)}`;

const closedMembers = <Member extends string>(
  all: readonly Member[],
): SettingFamilyMembers<Member> => ({
  all,
  fromKeySegment: (segment) =>
    all.find((member) => toKeySegment(member) === segment) ?? null,
});

export const MAXIMUM_MCP_TOOL_NAME_LENGTH = 64;

/** The name of a tool of the MCP server */
export const MCP_TOOL_NAME_PATTERN = /^[a-z][a-z0-9_]*$/;

/**
 * The catalog of the tools is in the MCP package, thus the host checks that a
 * tool exists
 */
const MCP_TOOL_MEMBERS: SettingFamilyMembers<string> = {
  all: null,
  fromKeySegment: (segment) =>
    segment.length <= MAXIMUM_MCP_TOOL_NAME_LENGTH &&
    MCP_TOOL_NAME_PATTERN.test(segment)
      ? segment
      : null,
};

const recordIdSchema = z.string().regex(RECORD_ID_PATTERN);

const withoutDuplicates = (values: string[]) => [...new Set(values)];

/**
 * The limit of the raw entries of the iframe allowlist before the
 * deduplication. It only stops large requests: the deduplicated list has a
 * lower limit.
 */
const MAXIMUM_RAW_WIKI_IFRAME_ALLOWLIST_ENTRIES = 1_000;

/** The longest name of a host (RFC 1035) */
const MAXIMUM_HOSTNAME_LENGTH = 255;

/** Gives a typed entry for the record of the settings */
const defineSetting = <Value extends SettingValue>(
  definition: SettingDefinition<Value>,
) => definition;

const defineSettingFamily = <Member extends string, Value extends SettingValue>(
  definition: SettingFamilyDefinition<Member, Value>,
) => definition;

/**
 * The settings with one key. The settings pages show the tiles in the
 * sequence of this record.
 */
export const SETTINGS = {
  [SettingKey.InboxAutoOpen]: defineSetting({
    scope: SettingScope.Citizen,
    appId: AppId.Account,
    schema: z.boolean(),
    defaultValue: true,
    permission: null,
  }),
  [SettingKey.HumanResourcesRoleIds]: defineSetting({
    scope: SettingScope.Admin,
    appId: AppId.Iam,
    schema: z
      .array(recordIdSchema)
      .max(MAX_HUMAN_RESOURCES_ROLES)
      .transform(withoutDuplicates),
    defaultValue: [],
    permission: { resource: "role", operation: "manage" },
    references: SettingReference.Roles,
    tile: {
      title: "Human Resources",
      description:
        "Diese Rollen gelten als Human Resources. Neue Mitglieder sehen auf der Freigabe-Seite die Handles der Personen mit diesen Rollen. Es erscheinen nur Personen, die sich anmelden können und das höchste Level der Rolle erreicht haben.",
      input: {
        type: SettingInputType.RoleList,
        label: "Rollen",
        helpText: `Maximal ${MAX_HUMAN_RESOURCES_ROLES} Rollen sind möglich.`,
        maximum: MAX_HUMAN_RESOURCES_ROLES,
      },
    },
  }),
  [SettingKey.AuecConversionRate]: defineSetting({
    scope: SettingScope.Admin,
    appId: AppId.Silc,
    schema: z.number().int().min(1),
    defaultValue: 1,
    permission: { resource: "silcSetting", operation: "update" },
    tile: {
      title: "aUEC Umrechnungskurs",
      input: {
        type: SettingInputType.Number,
        label: "Wie viel aUEC entspricht ein SILC?",
        minimum: 1,
      },
    },
  }),
  /**
   * In the sequence of the landing page. A page that a user deleted after the
   * save stays in the list until the next save. The settings page of the wiki
   * has a special tile for it.
   */
  [SettingKey.WikiFeaturedPageIds]: defineSetting({
    scope: SettingScope.Admin,
    appId: AppId.Wiki,
    schema: z
      .array(recordIdSchema)
      .max(MAXIMUM_WIKI_FEATURED_PAGES)
      .transform(withoutDuplicates),
    defaultValue: [],
    permission: { resource: "wiki", operation: "manage" },
    references: SettingReference.LiveWikiPages,
  }),
  /** The dashboard tile checks the read permission of the viewer itself */
  [SettingKey.WikiDashboardPageId]: defineSetting({
    scope: SettingScope.Admin,
    appId: AppId.Wiki,
    schema: recordIdSchema.nullable(),
    defaultValue: null,
    permission: { resource: "wiki", operation: "manage" },
    references: SettingReference.LiveWikiPages,
    tile: {
      title: "Dashboard",
      description:
        "Der Inhalt dieser Seite wird auf dem Dashboard angezeigt – jedoch nur denen, die die Seite auch lesen dürfen.",
      input: { type: SettingInputType.WikiPage, label: "Seite" },
    },
  }),
  /**
   * The hostnames that generic iframes may embed: sorted, without duplicates.
   * An entry also allows all subdomains.
   */
  [SettingKey.WikiIframeAllowlist]: defineSetting({
    scope: SettingScope.Admin,
    appId: AppId.Wiki,
    schema: z
      .array(z.string().max(MAXIMUM_HOSTNAME_LENGTH))
      .max(MAXIMUM_RAW_WIKI_IFRAME_ALLOWLIST_ENTRIES)
      .transform((values) =>
        withoutDuplicates(
          values.map((value) => value.trim().toLowerCase()),
        ).toSorted(),
      )
      .refine(
        (hostnames) =>
          hostnames.length <= MAXIMUM_WIKI_IFRAME_ALLOWLIST_ENTRIES &&
          hostnames.every((hostname) => WIKI_HOSTNAME_PATTERN.test(hostname)),
        { message: "Invalid hostname" },
      ),
    defaultValue: [],
    permission: { resource: "wiki", operation: "manage" },
    tile: {
      title: "Freigegebene Domains für iframes",
      description:
        "Von diesen Domains können Websites in Wiki-Seiten eingebettet werden.",
      input: {
        type: SettingInputType.TextList,
        addLabel: "Domain hinzufügen",
        placeholder: "example.com",
        emptyText:
          "Keine Domains freigegeben. Eingebettete Websites (iframes) können nicht eingefügt werden.",
        note: "Eine Domain gilt auch für alle ihre Subdomains. Entfernte Domains werden auf bestehenden Seiten nicht mehr angezeigt.",
        entryPattern: WIKI_HOSTNAME_PATTERN.source,
        invalidEntryText:
          'Bitte eine gültige Domain angeben, z. B. "example.com".',
      },
    },
  }),
} as const satisfies Record<SettingKey, SettingDefinition>;

/**
 * The personal on/off switches have the default `true`, thus a new member is
 * switched on for everyone
 */
export const SETTING_FAMILIES = {
  /** The member is the kind of the notification (`NotificationKind`) */
  [SettingFamily.WebPushNotification]: defineSettingFamily({
    scope: SettingScope.Citizen,
    appId: AppId.Account,
    members: closedMembers(NOTIFICATION_KINDS_WITH_SETTING),
    schema: z.boolean(),
    defaultValue: true,
    permission: null,
  }),
  /** Also the dashboard tile of the calendar applies it */
  [SettingFamily.CalendarEntryType]: defineSettingFamily({
    scope: SettingScope.Citizen,
    appId: AppId.Calendar,
    members: closedMembers(CALENDAR_ENTRY_TYPES),
    schema: z.boolean(),
    defaultValue: true,
    permission: null,
  }),
  [SettingFamily.SeasonalTheme]: defineSettingFamily({
    scope: SettingScope.Citizen,
    appId: AppId.Account,
    members: closedMembers(Object.values(SeasonalEventKey)),
    schema: z.boolean(),
    defaultValue: true,
    permission: null,
  }),
  [SettingFamily.McpTool]: defineSettingFamily({
    scope: SettingScope.OAuthGrant,
    appId: AppId.AiAgents,
    members: MCP_TOOL_MEMBERS,
    schema: z.boolean(),
    defaultValue: true,
    permission: { resource: "mcp", operation: "use" },
  }),
  [SettingFamily.McpToolGroup]: defineSettingFamily({
    scope: SettingScope.OAuthGrant,
    appId: AppId.AiAgents,
    members: MCP_TOOL_MEMBERS,
    schema: z.boolean(),
    defaultValue: true,
    permission: { resource: "mcp", operation: "use" },
  }),
  /** The consumers of a link use `findWikiPageLinkTarget()` */
  [SettingFamily.WikiPageLink]: defineSettingFamily({
    scope: SettingScope.Admin,
    appId: AppId.Wiki,
    members: closedMembers(Object.values(WikiPageLinkKey)),
    schema: recordIdSchema.nullable(),
    defaultValue: null,
    permission: { resource: "wiki", operation: "manage" },
    references: SettingReference.LiveWikiPages,
    tile: {
      title: "Verknüpfte Seiten",
      description:
        "An diesen Stellen im SAM wird direkt auf ausgewählte Wiki-Seiten verwiesen.",
      input: {
        forMember: (member) => ({
          type: SettingInputType.WikiPage,
          label: WIKI_PAGE_LINK_TEXTS[member].label,
          helpText: WIKI_PAGE_LINK_TEXTS[member].description,
        }),
      },
    },
  }),
} as const satisfies {
  [Family in SettingFamily]: SettingFamilyDefinition<
    SettingFamilyMemberTypes[Family]
  >;
};

/** The value type of a setting with one key */
export type SettingValueOf<Key extends SettingKey> = z.output<
  (typeof SETTINGS)[Key]["schema"]
>;

/** The value type of the settings of a family */
export type SettingFamilyValueOf<Family extends SettingFamily> = z.output<
  (typeof SETTING_FAMILIES)[Family]["schema"]
>;

export const getSettingFamilyKey = <Family extends SettingFamily>(
  family: Family,
  member: SettingFamilyMemberTypes[Family],
): string => toFamilyKey(family, member);

/** The keys of all members of a family, none for a family without a closed list */
export const getSettingFamilyKeys = (family: SettingFamily): string[] => {
  const { members }: SettingFamilyDefinition = SETTING_FAMILIES[family];

  return (members.all ?? []).map((member) => toFamilyKey(family, member));
};

/** A key of the registry with its definition */
export type ResolvedSettingKey =
  | {
      readonly key: SettingKey;
      readonly family: null;
      readonly member: null;
      readonly definition: SettingDefinition;
    }
  | {
      readonly key: string;
      readonly family: SettingFamily;
      readonly member: string;
      readonly definition: SettingFamilyDefinition;
    };

const SETTING_KEYS: ReadonlySet<string> = new Set(Object.values(SettingKey));

const isSettingKey = (key: string): key is SettingKey => SETTING_KEYS.has(key);

/** Null for a key that the registry does not know */
export const resolveSettingKey = (key: string): ResolvedSettingKey | null => {
  if (key.length > MAXIMUM_SETTING_KEY_LENGTH) return null;

  if (isSettingKey(key))
    return {
      key,
      family: null,
      member: null,
      definition: SETTINGS[key],
    };

  for (const family of Object.values(SettingFamily)) {
    const prefix = `${family}.`;
    if (!key.startsWith(prefix)) continue;

    const definition: SettingFamilyDefinition = SETTING_FAMILIES[family];
    const member = definition.members.fromKeySegment(key.slice(prefix.length));
    if (member === null) return null;

    return { key, family, member, definition };
  }

  return null;
};

/**
 * Parses a stored value with the schema of its key. A missing row, a value
 * that the schema refuses and an unknown key give the default (an unknown key
 * gives null).
 */
export const parseSettingValue = (
  key: string,
  value: unknown,
): SettingValue => {
  const resolved = resolveSettingKey(key);
  if (!resolved) return null;

  const parsed = resolved.definition.schema.safeParse(value);

  return parsed.success ? parsed.data : resolved.definition.defaultValue;
};

export const isSameSettingValue = (left: SettingValue, right: SettingValue) =>
  JSON.stringify(left) === JSON.stringify(right);

/** A setting of a tile with its input */
export interface SettingTileField {
  readonly key: string;
  readonly input: SettingInput;
}

/** A generic tile of an admin settings page */
export interface SettingTileOfApp {
  /** The key of the setting, or the family */
  readonly id: string;
  readonly title: string;
  readonly description: string | null;
  readonly fields: readonly SettingTileField[];
}

/**
 * The generic tiles of the settings page of an app, in the sequence of the
 * registry: first the settings with one key, then the families
 */
export const getSettingTilesOfApp = (appId: AppId): SettingTileOfApp[] => [
  ...Object.values(SettingKey).flatMap((key): SettingTileOfApp[] => {
    const definition: SettingDefinition = SETTINGS[key];
    if (definition.appId !== appId || !definition.tile) return [];

    return [
      {
        id: key,
        title: definition.tile.title,
        description: definition.tile.description ?? null,
        fields: [{ key, input: definition.tile.input }],
      },
    ];
  }),
  ...Object.values(SettingFamily).flatMap((family): SettingTileOfApp[] => {
    const definition: SettingFamilyDefinition = SETTING_FAMILIES[family];
    const { tile, members } = definition;
    if (definition.appId !== appId || !tile || !members.all) return [];

    return [
      {
        id: family,
        title: tile.title,
        description: tile.description ?? null,
        fields: members.all.map((member) => ({
          key: toFamilyKey(family, member),
          input: tile.input.forMember(member),
        })),
      },
    ];
  }),
];
