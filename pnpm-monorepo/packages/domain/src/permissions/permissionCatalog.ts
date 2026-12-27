import { TaskRewardType, TaskVisibility } from "@sam-monorepo/database/browser";
import { PermissionGroup } from "./permissionTabs.js";

export interface CatalogPermission {
  readonly permissionString: string;
  /** The column group of the permission matrix and the section of the MCP catalog */
  readonly section: string;
  /** German. The permission matrix and the MCP catalog show it. */
  readonly title: string;
  /**
   * German. The permission editor shows it in place of the title, inside the
   * group or the tab (for example "Eintragen" in the tab "Strafpunkte"). It
   * can be longer than the title.
   */
  readonly editorLabel?: string;
  /** German. The role page shows it next to the checkbox. */
  readonly description?: string;
  /** The role page shows the description in a warning colour */
  readonly isDescriptionWarning?: boolean;
  /** The group also gives the tab of the permission editor */
  readonly group: PermissionGroup;
}

/**
 * Every permission that the role page offers as a checkbox: the checkboxes of
 * the permission editor, the columns of the permission matrix and the catalog
 * of the MCP server. The role page offers two more kinds of permission
 * strings, the rules of `isPermissionRule()`. Per-flow career access is not
 * among them: it is item access (see `FLOW_ACCESS`) and is granted under
 * Karriere → Einstellungen.
 *
 * The order of the array is the order of the permission editor: in each tab,
 * the groups are in the order of their first entries.
 */
export const PERMISSION_CATALOG: readonly CatalogPermission[] = [
  {
    section: "Citizen",
    title: "Notizarten verwalten",
    permissionString: "noteType;manage",
    group: PermissionGroup.NoteSettings,
  },
  {
    section: "Citizen",
    title: "Geheimhaltungsstufen verwalten",
    permissionString: "classificationLevel;manage",
    group: PermissionGroup.NoteSettings,
  },
  {
    section: "Citizen",
    title: "Citizen erstellen",
    editorLabel: "Erstellen",
    permissionString: "citizen;create",
    group: PermissionGroup.Citizen,
  },
  {
    section: "Citizen",
    title: "Citizen lesen",
    editorLabel: "Lesen",
    permissionString: "citizen;read",
    group: PermissionGroup.Citizen,
  },
  {
    section: "Citizen",
    title: "Citizen löschen",
    editorLabel: "Löschen",
    permissionString: "citizen;delete",
    group: PermissionGroup.Citizen,
  },
  {
    section: "Citizen",
    title: "Handle erstellen",
    editorLabel: "Erstellen",
    permissionString: "handle;create",
    group: PermissionGroup.Handle,
  },
  {
    section: "Citizen",
    title: "Handle löschen",
    editorLabel: "Löschen",
    permissionString: "handle;delete",
    group: PermissionGroup.Handle,
  },
  {
    section: "Citizen",
    title: "Handle bestätigen",
    editorLabel: "Bestätigen",
    permissionString: "handle;confirm",
    group: PermissionGroup.Handle,
  },
  {
    section: "Citizen",
    title: "Community Moniker erstellen",
    editorLabel: "Erstellen",
    permissionString: "community-moniker;create",
    group: PermissionGroup.CommunityMoniker,
  },
  {
    section: "Citizen",
    title: "Community Moniker löschen",
    editorLabel: "Löschen",
    permissionString: "community-moniker;delete",
    group: PermissionGroup.CommunityMoniker,
  },
  {
    section: "Citizen",
    title: "Community Moniker bestätigen",
    editorLabel: "Bestätigen",
    permissionString: "community-moniker;confirm",
    group: PermissionGroup.CommunityMoniker,
  },
  {
    section: "Citizen",
    title: "Citizen ID erstellen",
    editorLabel: "Erstellen",
    permissionString: "citizen-id;create",
    group: PermissionGroup.CitizenId,
  },
  {
    section: "Citizen",
    title: "Citizen ID löschen",
    editorLabel: "Löschen",
    permissionString: "citizen-id;delete",
    group: PermissionGroup.CitizenId,
  },
  {
    section: "Citizen",
    title: "Citizen ID bestätigen",
    editorLabel: "Bestätigen",
    permissionString: "citizen-id;confirm",
    group: PermissionGroup.CitizenId,
  },
  {
    section: "Citizen",
    title: "Discord ID erstellen",
    editorLabel: "Erstellen",
    permissionString: "discord-id;create",
    group: PermissionGroup.DiscordId,
  },
  {
    section: "Citizen",
    title: "Discord ID lesen",
    editorLabel: "Einsehen",
    permissionString: "discord-id;read",
    group: PermissionGroup.DiscordId,
  },
  {
    section: "Citizen",
    title: "Discord ID löschen",
    editorLabel: "Löschen",
    permissionString: "discord-id;delete",
    group: PermissionGroup.DiscordId,
  },
  {
    section: "Citizen",
    title: "Discord ID bestätigen",
    editorLabel: "Bestätigen",
    permissionString: "discord-id;confirm",
    group: PermissionGroup.DiscordId,
  },
  {
    section: "Citizen",
    title: "TeamSpeak ID erstellen",
    editorLabel: "Erstellen",
    permissionString: "teamspeak-id;create",
    group: PermissionGroup.TeamspeakId,
  },
  {
    section: "Citizen",
    title: "TeamSpeak ID lesen",
    editorLabel: "Einsehen",
    permissionString: "teamspeak-id;read",
    group: PermissionGroup.TeamspeakId,
  },
  {
    section: "Citizen",
    title: "TeamSpeak ID löschen",
    editorLabel: "Löschen",
    permissionString: "teamspeak-id;delete",
    group: PermissionGroup.TeamspeakId,
  },
  {
    section: "Citizen",
    title: "TeamSpeak ID bestätigen",
    editorLabel: "Bestätigen",
    permissionString: "teamspeak-id;confirm",
    group: PermissionGroup.TeamspeakId,
  },
  {
    section: "Citizen",
    title: "Zuletzt gesehen lesen",
    editorLabel: "Lesen",
    permissionString: "lastSeen;read",
    group: PermissionGroup.LastSeen,
  },

  {
    section: "Documents",
    title: "Onboarding",
    permissionString: "documentOnboarding;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "Alliance Manifest",
    editorLabel: "Alliance",
    permissionString: "documentAlliance;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "A1",
    permissionString: "documentA1;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "A2",
    permissionString: "documentA2;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "A3",
    permissionString: "documentA3;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "Member",
    permissionString: "documentMember;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "Recon",
    permissionString: "documentRecon;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "Dogfight",
    permissionString: "documentDogfight;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "Advanced Dogfight",
    permissionString: "documentAdvancedDogfight;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "Hands on Deck",
    editorLabel: "Hands On Deck",
    permissionString: "documentHandsOnDeck;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "Engineering",
    permissionString: "documentEngineering;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "Boots on the Ground",
    editorLabel: "Boots On The Ground",
    permissionString: "documentBootsOnTheGround;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "Captain on the Bridge",
    editorLabel: "Captain On The Bridge",
    permissionString: "documentCaptainOnTheBridge;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "Missiles",
    permissionString: "documentMissiles;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "Bombardment",
    permissionString: "documentBombardment;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "Interdict & Disable",
    editorLabel: "Interdict and Disable",
    permissionString: "documentInterdictAndDisable;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "Leadership",
    permissionString: "documentLeadership;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "Tech & Tactic",
    editorLabel: "Tech and Tactic",
    permissionString: "documentTechAndTactic;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "Frontline",
    permissionString: "documentFrontline;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "Lead the Pack",
    editorLabel: "Lead The Pack",
    permissionString: "documentLeadThePack;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "Supervisor",
    permissionString: "documentSupervisor;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "Manager",
    permissionString: "documentManager;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "Salvage",
    permissionString: "documentSalvage;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "Mining",
    permissionString: "documentMining;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "Trade & Transport",
    editorLabel: "Trade And Transport",
    permissionString: "documentTradeAndTransport;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "Scavenger",
    permissionString: "documentScavenger;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "Black Marketeer",
    editorLabel: "Marketeer",
    permissionString: "documentMarketeer;read",
    group: PermissionGroup.Documents,
  },
  {
    section: "Documents",
    title: "Polaris",
    permissionString: "documentPolaris;read",
    group: PermissionGroup.Documents,
  },

  {
    section: "Events",
    title: "Events lesen",
    permissionString: "event;read",
    group: PermissionGroup.Events,
  },
  {
    section: "Events",
    title: "Events erstellen",
    permissionString: "event;create",
    description:
      "Citizen mit dieser Berechtigung können eigene Events in der App erstellen und diese als Organisator verwalten.",
    group: PermissionGroup.Events,
  },
  {
    section: "Events",
    title: "Events verwalten",
    permissionString: "event;manage",
    group: PermissionGroup.Events,
  },
  {
    section: "Events",
    title: "Event-Vorlagen teilen",
    permissionString: "eventTemplateShare;manage",
    description:
      "Citizen mit dieser Berechtigung können die Event-Vorlagen, die sie besitzen oder verwalten, für Rollen freigeben.",
    group: PermissionGroup.Events,
  },
  // This permission controls nothing yet: the fleet of an event uses `orgFleet;read`.
  {
    section: "Events",
    title: "Event-Flotte lesen",
    permissionString: "eventFleet;read",
    group: PermissionGroup.Events,
  },
  {
    section: "Events",
    title: "Aufstellung - Posten verwalten",
    permissionString: "othersEventPosition;manage",
    description:
      "Citizen mit dieser Berechtigung können die Posten der Eventaufstellung bearbeiten, selbst wenn sie nicht Organisator des Events sind.",
    group: PermissionGroup.Events,
  },

  {
    section: "Fleet",
    title: "Gesamte Flotte einsehen",
    permissionString: "orgFleet;read",
    group: PermissionGroup.Fleet,
  },
  {
    section: "Fleet",
    title: "Schiffe anderer Citizen einsehen",
    permissionString: "otherShips;read",
    group: PermissionGroup.Fleet,
  },
  {
    section: "Fleet",
    title: "Eigene Schiffe verwalten",
    permissionString: "ship;manage",
    group: PermissionGroup.Fleet,
  },
  {
    section: "Fleet",
    title: "Schiffsmodelle verwalten",
    permissionString: "manufacturersSeriesAndVariants;manage",
    group: PermissionGroup.Fleet,
  },

  {
    section: "Organisationen",
    title: "Organisation lesen",
    editorLabel: "Lesen",
    permissionString: "organization;read",
    group: PermissionGroup.Organization,
  },
  {
    section: "Organisationen",
    title: "Organisation erstellen",
    editorLabel: "Erstellen",
    permissionString: "organization;create",
    group: PermissionGroup.Organization,
  },
  {
    section: "Organisationen",
    title: "Organisation löschen",
    editorLabel: "Löschen",
    permissionString: "organization;delete",
    group: PermissionGroup.Organization,
  },
  {
    section: "Organisationen",
    title: "Organisationsmitglieder lesen",
    editorLabel: "Lesen",
    permissionString: "organizationMembership;read",
    description:
      'Nutzer mit dieser Berechtigung können Organisationsmitglieder sehen, die ihre Sichtbarkeit auf "Visible" gesetzt haben.',
    group: PermissionGroup.OrganizationMembership,
  },
  {
    section: "Organisationen",
    title: "Redacted Organisationsmitglieder lesen",
    editorLabel: "Lesen (Redacted)",
    permissionString: "organizationMembership;read;alsoVisibilityRedacted=true",
    description:
      'Nutzer mit dieser Berechtigung können Organisationsmitglieder sehen, die ihre Sichtbarkeit auf "Redacted" gesetzt haben.',
    group: PermissionGroup.OrganizationMembership,
  },
  {
    section: "Organisationen",
    title: "Organisationsmitglieder erstellen",
    editorLabel: "Erstellen",
    permissionString: "organizationMembership;create",
    description:
      "Nutzer mit dieser Berechtigung können Citizen einer Organisation hinzufügen. Diese Mitgliedschaften gelten erst mal als unbestätigt.",
    group: PermissionGroup.OrganizationMembership,
  },
  {
    section: "Organisationen",
    title: "Organisationsmitglieder löschen",
    editorLabel: "Löschen",
    permissionString: "organizationMembership;delete",
    description:
      "Nutzer mit dieser Berechtigung können Citizen aus einer Organisation entfernen.",
    group: PermissionGroup.OrganizationMembership,
  },
  {
    section: "Organisationen",
    title: "Organisationsmitglieder bestätigen",
    editorLabel: "Bestätigen",
    permissionString: "organizationMembership;confirm",
    description:
      "Nutzer mit dieser Berechtigung können die Mitgliedschaft eines Citizen in einer Organisation bestätigen.",
    group: PermissionGroup.OrganizationMembership,
  },

  {
    section: "Remote Control Program",
    title: "Remote Control Program nutzen",
    permissionString: "remoteControlProgram;use",
    description:
      "Die Runtime im Browser starten, eigene Daten für andere freigeben und freigegebene Daten lesen.",
    group: PermissionGroup.RemoteControlProgram,
  },
  {
    section: "Remote Control Program",
    title: "Log Analyzer",
    permissionString: "logAnalyzer;read",
    description:
      "Das eigene Log und die Einträge lesen, die andere mit einer Live-Freigabe oder einer Verlaufsfreigabe teilen. Braucht zusätzlich „Remote Control Program nutzen“.",
    group: PermissionGroup.RemoteControlProgram,
  },

  {
    section: "SILC",
    title: "Eigenen Kontostand lesen",
    editorLabel: "Eigenen Kontostand einsehen",
    permissionString: "silcBalanceOfCurrentCitizen;read",
    description:
      "Citizen mit dieser Berechtigung können ihren eigenen SILC-Kontostand einsehen.",
    group: PermissionGroup.Silc,
  },
  {
    section: "SILC",
    title: "Alle Kontostände lesen",
    editorLabel: "Alle Kontostände einsehen",
    permissionString: "silcBalanceOfOtherCitizen;read",
    description:
      "Citizen mit dieser Berechtigung können die SILC-Kontostände aller Citizen einsehen.",
    group: PermissionGroup.Silc,
  },
  {
    section: "SILC",
    title: "SINcome lesen",
    editorLabel: "SINcome einsehen",
    permissionString: "profitDistributionCycle;read",
    description: "Citizen mit dieser Berechtigung können die SINcome einsehen.",
    group: PermissionGroup.Silc,
  },
  {
    section: "SILC",
    title: "SINcome verwalten",
    permissionString: "profitDistributionCycle;manage",
    description:
      "Citizen mit dieser Berechtigung können die SINcome verwalten.",
    group: PermissionGroup.Silc,
  },
  {
    section: "SILC",
    title: "Eigene Transaktionen lesen",
    editorLabel: "Eigene Transaktionen einsehen",
    permissionString: "silcTransactionOfCurrentCitizen;read",
    description:
      "Citizen mit dieser Berechtigung können die SILC-Transaktionen zum eigenen Konto einsehen.",
    group: PermissionGroup.Silc,
  },
  {
    section: "SILC",
    title: "Alle Transaktionen lesen",
    editorLabel: "Alle Transaktionen einsehen",
    permissionString: "silcTransactionOfOtherCitizen;read",
    description:
      "Citizen mit dieser Berechtigung können die SILC-Transaktionen aller Citizen einsehen.",
    group: PermissionGroup.Silc,
  },
  {
    section: "SILC",
    title: "Transaktionen erstellen",
    permissionString: "silcTransactionOfOtherCitizen;create",
    description:
      "Citizen mit dieser Berechtigung können SILC-Transaktionen erstellen.",
    group: PermissionGroup.Silc,
  },
  {
    section: "SILC",
    title: "Transaktionen bearbeiten und löschen",
    permissionString: "silcTransactionOfOtherCitizen;manage",
    description:
      "Citizen mit dieser Berechtigung können SILC-Transaktionen bearbeiten und löschen.",
    group: PermissionGroup.Silc,
  },
  {
    section: "SILC",
    title: "Einstellungen verwalten",
    editorLabel: "Einstellungen bearbeiten",
    permissionString: "silcSetting;manage",
    description:
      "Citizen mit dieser Berechtigung können SILC-Einstellungen bearbeiten.",
    group: PermissionGroup.Silc,
  },

  {
    section: "Strafpunkte",
    title: "Alle Strafpunkte lesen",
    editorLabel: "Lesen",
    permissionString: "penaltyEntry;read",
    description:
      "Citizen mit dieser Berechtigung können Strafpunkte von anderen Citizen lesen.",
    group: PermissionGroup.PenaltyPoints,
  },
  {
    section: "Strafpunkte",
    title: "Strafpunkte eintragen",
    editorLabel: "Eintragen",
    permissionString: "penaltyEntry;create",
    description:
      "Citizen mit dieser Berechtigung können Strafpunkte bei anderen Citizen eintragen.",
    group: PermissionGroup.PenaltyPoints,
  },
  {
    section: "Strafpunkte",
    title: "Strafpunkte löschen",
    editorLabel: "Löschen",
    permissionString: "penaltyEntry;delete",
    description:
      "Citizen mit dieser Berechtigung können Strafpunkte bei anderen Citizen löschen. Dies sollte nur in Ausnahmefällen verwendet werden. Wenn Strafpunkte selbstständig ablaufen sollen, sollte stattdessen für den Eintrag ein Verfallsdatum angegeben werden.",
    group: PermissionGroup.PenaltyPoints,
  },
  {
    section: "Strafpunkte",
    title: "Eigene Strafpunkte lesen",
    permissionString: "ownPenaltyEntry;read",
    description:
      "Citizen mit dieser Berechtigung können ihre eigenen Strafpunkte lesen.",
    group: PermissionGroup.PenaltyPoints,
  },

  {
    section: "Tasks",
    title: "Lesen - Öffentliche, personalisierte oder Gruppe",
    editorLabel: "Öffentlich, personalisiert oder Gruppe",
    permissionString: "task;read",
    description:
      "Citizen mit dieser Berechtigung können öffentliche Tasks lesen sowie personalisierte und Gruppen-Tasks, die ihnen zugewiesen sind.",
    group: PermissionGroup.TaskRead,
  },
  {
    section: "Tasks",
    title: "Lesen - Gelöschte",
    editorLabel: "Gelöscht",
    permissionString: "task;read;taskDeleted=1",
    description:
      "Citizen mit dieser Berechtigung können gelöschte Tasks lesen.",
    group: PermissionGroup.TaskRead,
  },
  {
    section: "Tasks",
    title: "Erstellen - Öffentlich",
    editorLabel: "Öffentlich",
    permissionString: "task;create",
    description:
      "Citizen mit dieser Berechtigung können einen öffentlichen Task erstellen, welcher von allen eingesehen und angenommen werden kann.",
    group: PermissionGroup.TaskCreate,
  },
  {
    section: "Tasks",
    title: "Erstellen - Personalisiert oder Gruppe",
    editorLabel: "Personalisiert oder Gruppe",
    permissionString: `task;create;taskVisibility=${TaskVisibility.PERSONALIZED}`,
    description:
      "Citizen mit dieser Berechtigung können einen personalisierten oder Gruppen-Task erstellen.",
    group: PermissionGroup.TaskCreate,
  },
  {
    section: "Tasks",
    title: "Erstellen - Mit neuen SILC",
    editorLabel: "Mit neuen SILC",
    permissionString: `task;create;taskVisibility=${TaskVisibility.PERSONALIZED};taskRewardType=${TaskRewardType.NEW_SILC}`,
    description:
      "Citizen mit dieser Berechtigung können einen personalisierten oder Gruppen-Task erstellen, welcher neue SILC als Belohnung hat. Bei solchen Tasks brauchen sie diese Berechtigung auch, um die Belohnung oder die Anzahl der Erfüllungen zu ändern oder eine Erfüllung zurückzunehmen.",
    group: PermissionGroup.TaskCreate,
  },
  {
    section: "Tasks",
    title: "Verwalten",
    editorLabel: "Tasks verwalten",
    permissionString: "task;manage",
    description:
      "Citizen mit dieser Berechtigung können alle Arten von Tasks einsehen, erstellen und bearbeiten.",
    group: PermissionGroup.TaskManage,
  },

  {
    section: "Wiki",
    title: "Seiten auf oberster Ebene erstellen",
    permissionString: "wiki;create",
    description:
      "Citizen mit dieser Berechtigung können Seiten auf der obersten Ebene erstellen. Unterseiten können unabhängig davon von allen erstellt werden, die die übergeordnete Seite bearbeiten dürfen.",
    group: PermissionGroup.Wiki,
  },
  {
    section: "Wiki",
    title: "Verwalten",
    permissionString: "wiki;manage",
    description:
      "Citizen mit dieser Berechtigung können die Wiki-Einstellungen bearbeiten und alle Seiten unabhängig von deren Berechtigungen lesen, bearbeiten und verwalten.",
    group: PermissionGroup.Wiki,
  },

  {
    section: "Sonstiges",
    title: "Anmelden",
    permissionString: "login;manage",
    group: PermissionGroup.Other,
  },
  {
    section: "Sonstiges",
    title: "Gesperrt",
    permissionString: "login;negate",
    description: "Negiert Anmelden anderer Rollen",
    group: PermissionGroup.Other,
  },
  {
    section: "Sonstiges",
    title: "Benutzer lesen",
    permissionString: "user;read",
    group: PermissionGroup.Other,
  },
  {
    section: "Sonstiges",
    title: "Datenschutzerklärung bestätigen",
    permissionString: "user;manage",
    group: PermissionGroup.Other,
  },
  {
    section: "Sonstiges",
    title: "Rollen inkl. Berechtigungen verwalten",
    permissionString: "role;manage",
    group: PermissionGroup.Other,
  },
  {
    section: "Sonstiges",
    title: "MCP-Server nutzen",
    permissionString: "mcp;use",
    description:
      "KI-Clients wie Claude mit SAM verbinden. Die Clients arbeiten mit den Berechtigungen des Benutzers.",
    group: PermissionGroup.Other,
  },
  {
    section: "Sonstiges",
    title: "System Log lesen",
    permissionString: "systemLog;read",
    description:
      "⚠️ Benutzer mit dieser Berechtigung können vertrauliche Informationen und personenbezogene Daten (PII) einsehen. Diese Berechtigung sollte nur einem sehr begrenzten Personenkreis gewährt werden.",
    isDescriptionWarning: true,
    group: PermissionGroup.Other,
  },
  {
    section: "Sonstiges",
    title: "Globale Statistiken lesen",
    permissionString: "globalStatistics;read",
    description:
      "Das Dashboard der Statistiken zeigt alle Rollen, auch Rollen, die der Benutzer nicht sehen darf. Die MCP-Tools geben nur die sichtbaren Rollen.",
    group: PermissionGroup.Other,
  },
  {
    section: "Sonstiges",
    title: "Uploads verwalten",
    permissionString: "upload;manage",
    description:
      "Zeigt in der Uploads-App die Uploads aller Benutzer inkl. Urheber an und erlaubt das Löschen beliebiger Uploads.",
    group: PermissionGroup.Other,
  },
  {
    section: "Sonstiges",
    title: "Benachrichtigungen",
    permissionString: "manualNotification;manage",
    description:
      "Benachrichtigungen mit eigenem Titel und Text an Citizens oder Rollen senden und die gesendeten Benachrichtigungen einsehen.",
    group: PermissionGroup.Other,
  },
  {
    section: "Sonstiges",
    title: "Patches verwalten",
    permissionString: "gamePatch;manage",
    description:
      "Die LIVE-Patches von Star Citizen mit einem KI-Client wie Claude über den MCP-Server eintragen, ändern und löschen. Das Statistik-Dashboard, das aUEC Wallet und der Kalender zeigen diese Patches an.",
    group: PermissionGroup.Other,
  },
  {
    section: "Sonstiges",
    title: "Externe Apps verwalten",
    permissionString: "externalApp;manage",
    description:
      "Unter Apps → Externe Apps alle externen Apps anlegen, bearbeiten, veröffentlichen und löschen. Dabei lässt sich auch festlegen, dass eine App erfährt, wer sie öffnet und welche Berechtigungen die Person hat.",
    group: PermissionGroup.Other,
  },

  {
    section: "Karriere",
    title: "Karrierebäume verwalten",
    permissionString: "career;manage",
    description:
      "Nutzer mit dieser Berechtigung können unter Karriere → Einstellungen Karrierebäume anlegen, duplizieren, umbenennen, sortieren und löschen sowie deren Berechtigungen vergeben. Zusätzlich können sie jeden Karrierebaum lesen und bearbeiten.",
    group: PermissionGroup.Other,
  },

  {
    section: "Spynet",
    title: "Aktivität-Seite öffnen",
    editorLabel: "Aktivität",
    permissionString: "spynetActivity;read",
    description: "Ermöglicht das Aufrufen der Aktivität-Seite im Spynet.",
    group: PermissionGroup.Spynet,
  },
  {
    section: "Spynet",
    title: "Citizen-Seite öffnen",
    editorLabel: "Citizen",
    permissionString: "spynetCitizen;read",
    description: "Ermöglicht das Aufrufen der Citizen-Seite im Spynet.",
    group: PermissionGroup.Spynet,
  },
  {
    section: "Spynet",
    title: "Notizen-Seite öffnen",
    editorLabel: "Notizen",
    permissionString: "spynetNotes;read",
    description: "Ermöglicht das Aufrufen der Notizen-Seite im Spynet.",
    group: PermissionGroup.Spynet,
  },
  {
    section: "Spynet",
    title: "Sonstige-Seite öffnen",
    editorLabel: "Sonstige",
    permissionString: "spynetOther;read",
    description: "Ermöglicht das Aufrufen der Sonstige-Seite im Spynet.",
    group: PermissionGroup.Spynet,
  },
];

const CATALOG_PERMISSION_STRINGS: ReadonlySet<string> = new Set(
  PERMISSION_CATALOG.map((permission) => permission.permissionString),
);

export const isCatalogPermissionString = (value: string): boolean =>
  CATALOG_PERMISSION_STRINGS.has(value);

export const ROLE_RULE_OPERATIONS = [
  "manage",
  "read",
  "assign",
  "dismiss",
] as const;

export const NOTE_RULE_OPERATIONS = [
  "manage",
  "create",
  "read",
  "readRedacted",
  "update",
  "delete",
  "confirm",
] as const;

/** The resources of `isPermissionRule()`. They have no entry in the catalog. */
export const PERMISSION_RULE_RESOURCES = ["note", "otherRole"] as const;

const RULE_TARGET = String.raw`(?:\*|[\w-]+)`;

const ROLE_RULE_PATTERN = new RegExp(
  `^otherRole;(?:${ROLE_RULE_OPERATIONS.join("|")});roleId=${RULE_TARGET}$`,
);

const NOTE_RULE_PATTERN = new RegExp(
  `^note;(?:${NOTE_RULE_OPERATIONS.join("|")});noteTypeId=${RULE_TARGET};classificationLevelId=${RULE_TARGET}(?:;alsoUnconfirmed=true)?$`,
);

/**
 * Whether the string is a rule of the role page: the access to other roles
 * (`otherRole;<operation>;roleId=<id or *>`) or the access to notes
 * (`note;<operation>;noteTypeId=<id or *>;classificationLevelId=<id or *>`,
 * optionally followed by `;alsoUnconfirmed=true`)
 */
export const isPermissionRule = (value: string) =>
  ROLE_RULE_PATTERN.test(value) || NOTE_RULE_PATTERN.test(value);
