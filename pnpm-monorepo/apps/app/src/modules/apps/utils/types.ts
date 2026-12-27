import type { Page } from "@/modules/common/components/layouts/DefaultLayout/Navigation";
import type { Actor } from "@sam-monorepo/application";
import type { AppId, AppTag, ReadMarkerSubject } from "@sam-monorepo/domain";
import type { StaticImageData } from "next/image";
import type { ComponentType, ReactElement, ReactNode } from "react";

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
  GameMfdDashboard = "gameMfdDashboard",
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

/** Pages of an app with their own rule instead of the rule of the app */
export interface AppPageRule {
  /** The route of the pages, also of its sub-routes */
  readonly path: string;
  readonly access: AppAccessRule;
}

/** An entry of `INTEGRATED_APPS`: everything that the shell knows of an app */
export interface IntegratedAppDefinition<Id extends AppId = AppId> {
  /** Also the slug of the app, see `AppId` */
  readonly id: Id;
  readonly href: string;
  readonly description: string;
  readonly imageSrc: StaticImageData | null;
  /** In Ctrl+K and in the mobile action bar */
  readonly icon: ReactElement;
  readonly tags: readonly AppTag[];
  readonly featured: boolean;
  readonly access: AppAccessRule;
  /** The exceptions from the rule of the app, see `authorizeAppPage()` */
  readonly pageRules?: readonly AppPageRule[];
  readonly commandMenu: AppCommandMenuDefinition;
  /** The tabs of the layout of the app, in this order */
  readonly navigation: readonly AppNavigationEntry[];
  readonly createForms: readonly CreateFormDefinition[];
  /**
   * The new items of these subject types add up to the dot of the app. Only
   * items with a "Neu" marker on the start page of the app can raise the dot,
   * thus the user finds the reason for it there.
   */
  readonly badgeSources: readonly ReadMarkerSubject[];
}

/** Exactly one entry for each app, with the id of its key */
export type IntegratedApps = {
  readonly [Id in AppId]: IntegratedAppDefinition<Id>;
};

export enum AppKind {
  Integrated = "integrated",
  External = "external",
  Redacted = "redacted",
}

interface AppLinkBase {
  readonly tags: readonly AppTag[];
  readonly featured: boolean;
}

/** The screenshot of an app: a file of the app, or an upload */
export interface AppImage {
  readonly src: StaticImageData | string;
  readonly isUnoptimized: boolean;
}

/** An app that the viewer may open, as the tiles and the lists show it */
export interface OpenableAppLink extends AppLinkBase {
  readonly kind: AppKind.Integrated | AppKind.External;
  readonly name: string;
  readonly slug: string;
  readonly href: string;
  readonly description: string | null;
  readonly image: AppImage | null;
  readonly aboutHref: string | null;
}

/**
 * An app that the viewer may not open. It has no name, because the browser of
 * the viewer gets this entry.
 */
export interface RedactedAppLink extends AppLinkBase {
  readonly kind: AppKind.Redacted;
  readonly id: string;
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
  /** The tabs of the app that are not a sub-entry: only a search shows them */
  readonly tabs: readonly CommandMenuSubEntry[];
}

export type CommandMenuSubEntry = Omit<CommandMenuSubEntryDefinition, "access">;

/** A form of the menu "Neu" that the viewer may use */
export type CreateFormEntry = Omit<CreateFormDefinition, "access">;

/** A page of an external app in the menu "Neu" */
export interface CreateLinkEntry {
  readonly label: string;
  readonly href: string;
}
