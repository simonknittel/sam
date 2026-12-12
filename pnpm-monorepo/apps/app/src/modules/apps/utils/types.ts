import type { Page } from "@/modules/common/components/layouts/DefaultLayout/Navigation";
import type { EmbedAuthentication } from "@/modules/embed-authentication/utils/types";
import type { Actor, OpenDecisionKind } from "@sam-monorepo/application";
import type { AppId, ReadMarkerSubject } from "@sam-monorepo/domain";
import type { StaticImageData } from "next/image";
import type { ComponentType, ReactElement, ReactNode } from "react";

export enum AppTag {
  Economics = "economics",
  Fun = "fun",
  Security = "security",
  System = "system",
}

export const APP_TAG_LABELS: Readonly<Record<AppTag, string>> = {
  [AppTag.Economics]: "Economics",
  [AppTag.Fun]: "Fun",
  [AppTag.Security]: "Security",
  [AppTag.System]: "System",
};

/**
 * Who may use an app, a tab or an entry. An empty rule lets everybody with
 * the clearance of the app shell in.
 */
export interface AppAccessRule {
  /** One of these permission strings is sufficient */
  readonly permissionStrings?: readonly string[];
  /**
   * For a rule that permission strings cannot express, for example the
   * career flows, whose access is in a table. Evaluated in addition to
   * `permissionStrings`, thus a rule with both needs both.
   */
  readonly check?: (actor: Actor) => boolean | Promise<boolean>;
}

export interface AppTabDefinition {
  readonly title: string;
  readonly url: string;
  readonly access?: AppAccessRule;
  /** Shown after the title when it is above 0, for example open reports */
  readonly count?: () => Promise<number>;
  readonly icon?: ReactNode;
  /** Opens outside the shell of the app */
  readonly external?: boolean;
}

/** Tabs that come from data, for example one tab for each career flow */
export interface LoadedAppTabs {
  readonly load: (actor: Actor) => Promise<Page[]>;
}

export type AppNavigationEntry = AppTabDefinition | LoadedAppTabs;

/** The pages of the menu (Ctrl+K) that are more than a list of links */
export enum CommandMenuPage {
  SpynetSearch = "spynet-search",
}

export interface CommandMenuSubEntryDefinition {
  readonly label: string;
  readonly keywords?: readonly string[];
  readonly access?: AppAccessRule;
  readonly target:
    { readonly href: string } | { readonly page: CommandMenuPage };
}

export interface AppCommandMenuDefinition {
  readonly keywords: readonly string[];
  /**
   * With sub-entries, the entry of the app opens a page of the menu with
   * them, instead of the app
   */
  readonly subEntries:
    | readonly CommandMenuSubEntryDefinition[]
    | ((actor: Actor) => readonly CommandMenuSubEntryDefinition[])
    | null;
}

/** The value names the form for `openCreateModal()` */
export enum CreateFormId {
  Citizen = "citizen",
  Event = "event",
  EventTemplate = "eventTemplate",
  Flow = "flow",
  ManualNotification = "manualNotification",
  Organization = "organization",
  PenaltyEntry = "penaltyEntry",
  ProfitDistributionCycle = "profitDistributionCycle",
  Role = "role",
  Ship = "ship",
  SilcTransaction = "silcTransaction",
  Task = "task",
  WikiPage = "wikiPage",
}

export enum CreateFormWidth {
  Narrow = "narrow",
  Wide = "wide",
}

/**
 * Each form ignores what it does not declare, thus the payload stays a plain
 * optional prop bag
 */
export interface CreateFormPayload {
  readonly templateId?: string;
}

export interface CreateFormProps extends CreateFormPayload {
  readonly className?: string;
  /** A form that redirects after the success does not need it */
  readonly onSuccess?: () => void;
}

export interface CreateFormDefinition {
  readonly id: CreateFormId;
  /** The entry in the menu "Neu" and in Ctrl+K */
  readonly label: string;
  readonly heading: string;
  readonly width: CreateFormWidth;
  readonly access: AppAccessRule;
  /**
   * A lazily loaded client component of `createFormComponents.tsx`: only
   * the export of a client module can go to the browser as a prop
   */
  readonly form: ComponentType<CreateFormProps>;
}

export enum BadgeSourceType {
  ReadMarker = "read_marker",
  OpenDecision = "open_decision",
}

interface ReadMarkerBadgeSource {
  readonly type: BadgeSourceType.ReadMarker;
  /** The new items of the subject type add to the dot of the app */
  readonly subject: ReadMarkerSubject;
}

/** The open decisions add to the dot of the app and show on the dashboard */
interface OpenDecisionBadgeSource {
  readonly type: BadgeSourceType.OpenDecision;
  readonly kind: OpenDecisionKind;
  /** The text below the name of the subject, for example "2 offene Meldungen" */
  readonly describe: (count: number) => string;
  /** The page with the control of the decision */
  readonly href: (subjectId: string) => string;
}

export type BadgeSource = ReadMarkerBadgeSource | OpenDecisionBadgeSource;

interface AppDefinitionBase {
  readonly description: string;
  readonly imageSrc: StaticImageData | null;
  /** In Ctrl+K and in the mobile action bar */
  readonly icon: ReactElement;
  readonly tags: readonly AppTag[];
  readonly featured: boolean;
  readonly access: AppAccessRule;
}

/** Pages of an app with their own rule instead of the rule of the app */
export interface AppPageRule {
  /** The route of the pages, also of its sub-routes */
  readonly path: string;
  readonly access: AppAccessRule;
}

/** An entry of `INTEGRATED_APPS`: everything that the shell knows of an app */
export interface IntegratedAppDefinition<
  Id extends AppId = AppId,
> extends AppDefinitionBase {
  /** Also the slug of the app, see `AppId` */
  readonly id: Id;
  readonly href: string;
  /** The exceptions from the rule of the app, see `authorizeAppPage()` */
  readonly pageRules?: readonly AppPageRule[];
  readonly commandMenu: AppCommandMenuDefinition;
  /** The tabs of the layout of the app, in this order */
  readonly navigation: readonly AppNavigationEntry[];
  readonly createForms: readonly CreateFormDefinition[];
  readonly badgeSources: readonly BadgeSource[];
}

/** Exactly one entry for each app, with the id of its key */
export type IntegratedApps = {
  readonly [Id in AppId]: IntegratedAppDefinition<Id>;
};

interface DefaultPageIframe {
  readonly iframeUrl: string;
}

interface DefaultPageExternal {
  readonly externalUrl: string;
}

interface CreateLink {
  readonly title: string;
  readonly slug: string;
}

interface TeamMember {
  readonly handle: string;
}

export type ExternalAppPage =
  | {
      readonly title: string;
      readonly slug: string;
      readonly iframeUrl: string;
    }
  | {
      readonly title: string;
      readonly externalUrl: string;
    }
  | {
      readonly title: string;
      readonly slug: string;
    };

/** An entry of `EXTERNAL_APPS` */
export interface ExternalAppDefinition extends AppDefinitionBase {
  readonly id: string;
  readonly name: string;
  /** A separate namespace from the integrated apps, see `AppKeyNamespace` */
  readonly slug: string;
  readonly defaultPage: DefaultPageIframe | DefaultPageExternal;
  readonly pages: readonly ExternalAppPage[];
  readonly createLinks: readonly CreateLink[];
  readonly team: readonly TeamMember[];
  readonly iframeSandbox?: string;
  /**
   * Set only for apps that can verify our tokens and that we control. All
   * iframe URLs of the app receive one.
   */
  readonly embedAuthentication?: EmbedAuthentication;
}

export enum AppKind {
  Integrated = "integrated",
  External = "external",
  Redacted = "redacted",
}

interface AppLinkBase {
  readonly name: string;
  readonly tags: readonly AppTag[];
  readonly featured: boolean;
}

/** An app that the viewer may open, as the tiles and the lists show it */
export interface OpenableAppLink extends AppLinkBase {
  readonly kind: AppKind.Integrated | AppKind.External;
  readonly slug: string;
  readonly href: string;
  readonly description: string;
  readonly imageSrc: StaticImageData | null;
  /** An external app that opens outside the shell */
  readonly opensExternally: boolean;
  readonly aboutHref: string | null;
}

/** An app that the viewer may not open: only its name, for the rotation */
export interface RedactedAppLink extends AppLinkBase {
  readonly kind: AppKind.Redacted;
}

export type AppLink = OpenableAppLink | RedactedAppLink;

/** An entry of Ctrl+K, resolved for the viewer on the server */
export interface CommandMenuAppEntry {
  readonly slug: string;
  readonly label: string;
  readonly keywords: readonly string[];
  readonly icon: ReactElement;
  readonly href: string;
  /** Null for an entry that opens the app directly */
  readonly subEntries: readonly CommandMenuSubEntry[] | null;
}

export type CommandMenuSubEntry = Omit<CommandMenuSubEntryDefinition, "access">;

/** A form of the menu "Neu" that the viewer may use */
export type CreateFormEntry = Omit<CreateFormDefinition, "access">;

/** A page of an external app in the menu "Neu" */
export interface CreateLinkEntry {
  readonly label: string;
  readonly href: string;
}

/** A subject with open decisions of the viewer, for the dashboard */
export interface OpenDecisionEntry {
  readonly key: string;
  readonly appName: string;
  readonly subjectName: string;
  readonly description: string;
  readonly href: string;
}
