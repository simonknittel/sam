import type * as z from "zod";
import type { AppId } from "../apps/appId.js";
import type { PermissionSet } from "../permissions/PermissionSet.js";

/**
 * The owner of a setting. The audit events store the value, thus a value must
 * never change.
 */
export enum SettingScope {
  /** No owner: one value for the whole organization */
  Admin = "admin",
  /** A personal setting of a citizen */
  Citizen = "citizen",
  /** A setting of a connected AI client (an OAuth grant of the MCP server) */
  OAuthGrant = "oauth_grant",
}

/** The values that the settings store. A row holds the value as JSON. */
export type SettingValue = boolean | number | string | string[] | null;

/** The ids in a value that must name existing rows */
export enum SettingReference {
  Roles = "roles",
  /** Pages of the global wiki that are not in the trash */
  LiveWikiPages = "live_wiki_pages",
}

/** The inputs of the generic tiles of the admin settings pages */
export enum SettingInputType {
  Number = "number",
  RoleList = "role_list",
  TextList = "text_list",
  WikiPage = "wiki_page",
}

export type SettingInput =
  | {
      readonly type: SettingInputType.Number;
      readonly label: string;
      readonly minimum: number;
    }
  | {
      readonly type: SettingInputType.RoleList;
      readonly label: string;
      readonly helpText: string;
      readonly maximum: number;
    }
  | {
      readonly type: SettingInputType.TextList;
      readonly addLabel: string;
      readonly placeholder: string;
      /** The text of the empty list */
      readonly emptyText: string;
      readonly note: string;
      /**
       * The client checks a new entry with this pattern: the source of a
       * regular expression, because a server component cannot give a
       * `RegExp` to a client component
       */
      readonly entryPattern: string;
      readonly invalidEntryText: string;
    }
  | {
      readonly type: SettingInputType.WikiPage;
      readonly label: string;
      readonly helpText?: string;
    };

/** The input of each member of a family */
export interface SettingFamilyInput<Member extends string> {
  forMember(member: Member): SettingInput;
}

/** The tile of an admin setting on the settings page of its app */
export interface SettingTile<Input> {
  readonly title: string;
  readonly description?: string;
  readonly input: Input;
}

interface SettingPermission {
  readonly resource: PermissionSet["resource"];
  readonly operation: PermissionSet["operation"];
}

interface SettingDefinitionBase<Value extends SettingValue> {
  readonly scope: SettingScope;
  readonly appId: AppId;
  /**
   * The save validates the value with it, and the reads parse each row with
   * it. A row that the schema refuses gives the default.
   */
  readonly schema: z.ZodType<Value>;
  /**
   * The value without a row. A save of the default removes the row, thus a
   * row exists only for a value that is not the default: an on/off switch
   * (default `true`) has a row only when it is off, with the value `false`.
   */
  readonly defaultValue: Value;
  /**
   * The permission to change the setting. Each admin setting has one. A
   * personal setting needs only its owner.
   */
  readonly permission: SettingPermission | null;
  readonly references?: SettingReference;
}

/** A setting with one key */
export interface SettingDefinition<
  Value extends SettingValue = SettingValue,
> extends SettingDefinitionBase<Value> {
  /**
   * Only an admin setting that the generic tile shows. A setting without a
   * tile has a special tile or a personal settings page.
   */
  readonly tile?: SettingTile<SettingInput>;
}

/** The members of a key family, see `getSettingFamilyKey()` */
export interface SettingFamilyMembers<Member extends string> {
  /**
   * Null for a family without a closed list, for example the MCP tools: the
   * generic saves refuse its keys, because only the host can check that a
   * member exists
   */
  readonly all: readonly Member[] | null;
  /** Null for a segment that names no member */
  fromKeySegment(segment: string): Member | null;
}

/** Settings with one key for each member, for example each notification type */
export interface SettingFamilyDefinition<
  Member extends string = string,
  Value extends SettingValue = SettingValue,
> extends SettingDefinitionBase<Value> {
  readonly members: SettingFamilyMembers<Member>;
  /**
   * Only an admin setting that the generic tile shows: one tile with one input
   * for each member
   */
  readonly tile?: SettingTile<SettingFamilyInput<Member>>;
}
