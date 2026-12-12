import { TaskRewardType, TaskVisibility } from "@sam-monorepo/database/browser";
import { PermissionGroup, PermissionTab } from "./permissionTabs.js";

export interface CatalogPermission {
  readonly permissionString: string;
  /** The column group of the permission matrix and the section of the MCP catalog */
  readonly section: string;
  /** German. The permission matrix and the MCP catalog show it. */
  readonly title: string;
  /**
   * German. The permission editor shows it in place of the title, inside the
   * group or the tab (for example "Eintragen" in the tab "Strafpunkte").
   */
  readonly shortLabel?: string;
  /** German. The role page shows it next to the checkbox. */
  readonly description?: string;
  readonly tab: PermissionTab;
  readonly group: PermissionGroup;
  /**
   * The position in the tab of the permission editor. The first permission of
   * a group also gives the position of the group.
   */
  readonly order: number;
}

/**
 * Every permission that the role page offers as a checkbox: the checkboxes of
 * the permission editor, the columns of the permission matrix and the catalog
 * of the MCP server. The role page offers two more kinds of permission
 * strings, the rules of `isPermissionRule()`. Per-flow career access is not
 * among them: it is item access (see `FLOW_ACCESS`) and is granted under
 * Karriere → Einstellungen.
 */
export const PERMISSION_CATALOG = [
  {
    section: "Citizen",
    title: "Notizarten verwalten",
    permissionString: "noteType;manage",
    tab: PermissionTab.Citizen,
    group: PermissionGroup.NoteSettings,
    order: 10,
  },
  {
    section: "Citizen",
    title: "Geheimhaltungsstufen verwalten",
    permissionString: "classificationLevel;manage",
    tab: PermissionTab.Citizen,
    group: PermissionGroup.NoteSettings,
    order: 20,
  },
  {
    section: "Citizen",
    title: "Citizen erstellen",
    shortLabel: "Erstellen",
    permissionString: "citizen;create",
    tab: PermissionTab.Citizen,
    group: PermissionGroup.Citizen,
    order: 30,
  },
  {
    section: "Citizen",
    title: "Citizen lesen",
    shortLabel: "Lesen",
    permissionString: "citizen;read",
    tab: PermissionTab.Citizen,
    group: PermissionGroup.Citizen,
    order: 40,
  },
  {
    section: "Citizen",
    title: "Citizen löschen",
    shortLabel: "Löschen",
    permissionString: "citizen;delete",
    tab: PermissionTab.Citizen,
    group: PermissionGroup.Citizen,
    order: 50,
  },
  {
    section: "Citizen",
    title: "Handle erstellen",
    shortLabel: "Erstellen",
    permissionString: "handle;create",
    tab: PermissionTab.Citizen,
    group: PermissionGroup.Handle,
    order: 60,
  },
  {
    section: "Citizen",
    title: "Handle löschen",
    shortLabel: "Löschen",
    permissionString: "handle;delete",
    tab: PermissionTab.Citizen,
    group: PermissionGroup.Handle,
    order: 70,
  },
  {
    section: "Citizen",
    title: "Handle bestätigen",
    shortLabel: "Bestätigen",
    permissionString: "handle;confirm",
    tab: PermissionTab.Citizen,
    group: PermissionGroup.Handle,
    order: 80,
  },
  {
    section: "Citizen",
    title: "Community Moniker erstellen",
    shortLabel: "Erstellen",
    permissionString: "community-moniker;create",
    tab: PermissionTab.Citizen,
    group: PermissionGroup.CommunityMoniker,
    order: 90,
  },
  {
    section: "Citizen",
    title: "Community Moniker löschen",
    shortLabel: "Löschen",
    permissionString: "community-moniker;delete",
    tab: PermissionTab.Citizen,
    group: PermissionGroup.CommunityMoniker,
    order: 100,
  },
  {
    section: "Citizen",
    title: "Community Moniker bestätigen",
    shortLabel: "Bestätigen",
    permissionString: "community-moniker;confirm",
    tab: PermissionTab.Citizen,
    group: PermissionGroup.CommunityMoniker,
    order: 110,
  },
  {
    section: "Citizen",
    title: "Citizen ID erstellen",
    shortLabel: "Erstellen",
    permissionString: "citizen-id;create",
    tab: PermissionTab.Citizen,
    group: PermissionGroup.CitizenId,
    order: 120,
  },
  {
    section: "Citizen",
    title: "Citizen ID löschen",
    shortLabel: "Löschen",
    permissionString: "citizen-id;delete",
    tab: PermissionTab.Citizen,
    group: PermissionGroup.CitizenId,
    order: 130,
  },
  {
    section: "Citizen",
    title: "Citizen ID bestätigen",
    shortLabel: "Bestätigen",
    permissionString: "citizen-id;confirm",
    tab: PermissionTab.Citizen,
    group: PermissionGroup.CitizenId,
    order: 140,
  },
  {
    section: "Citizen",
    title: "Discord ID erstellen",
    shortLabel: "Erstellen",
    permissionString: "discord-id;create",
    tab: PermissionTab.Citizen,
    group: PermissionGroup.DiscordId,
    order: 150,
  },
  {
    section: "Citizen",
    title: "Discord ID lesen",
    shortLabel: "Lesen",
    permissionString: "discord-id;read",
    tab: PermissionTab.Citizen,
    group: PermissionGroup.DiscordId,
    order: 160,
  },
  {
    section: "Citizen",
    title: "Discord ID löschen",
    shortLabel: "Löschen",
    permissionString: "discord-id;delete",
    tab: PermissionTab.Citizen,
    group: PermissionGroup.DiscordId,
    order: 170,
  },
  {
    section: "Citizen",
    title: "Discord ID bestätigen",
    shortLabel: "Bestätigen",
    permissionString: "discord-id;confirm",
    tab: PermissionTab.Citizen,
    group: PermissionGroup.DiscordId,
    order: 180,
  },
  {
    section: "Citizen",
    title: "TeamSpeak ID erstellen",
    shortLabel: "Erstellen",
    permissionString: "teamspeak-id;create",
    tab: PermissionTab.Citizen,
    group: PermissionGroup.TeamspeakId,
    order: 190,
  },
  {
    section: "Citizen",
    title: "TeamSpeak ID lesen",
    shortLabel: "Lesen",
    permissionString: "teamspeak-id;read",
    tab: PermissionTab.Citizen,
    group: PermissionGroup.TeamspeakId,
    order: 200,
  },
  {
    section: "Citizen",
    title: "TeamSpeak ID löschen",
    shortLabel: "Löschen",
    permissionString: "teamspeak-id;delete",
    tab: PermissionTab.Citizen,
    group: PermissionGroup.TeamspeakId,
    order: 210,
  },
  {
    section: "Citizen",
    title: "TeamSpeak ID bestätigen",
    shortLabel: "Bestätigen",
    permissionString: "teamspeak-id;confirm",
    tab: PermissionTab.Citizen,
    group: PermissionGroup.TeamspeakId,
    order: 220,
  },
  {
    section: "Citizen",
    title: "Zuletzt gesehen lesen",
    shortLabel: "Lesen",
    permissionString: "lastSeen;read",
    tab: PermissionTab.Citizen,
    group: PermissionGroup.LastSeen,
    order: 230,
  },

  {
    section: "Documents",
    title: "Onboarding",
    permissionString: "documentOnboarding;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 10,
  },
  {
    section: "Documents",
    title: "Alliance Manifest",
    permissionString: "documentAlliance;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 20,
  },
  {
    section: "Documents",
    title: "A1",
    permissionString: "documentA1;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 30,
  },
  {
    section: "Documents",
    title: "A2",
    permissionString: "documentA2;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 40,
  },
  {
    section: "Documents",
    title: "A3",
    permissionString: "documentA3;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 50,
  },
  {
    section: "Documents",
    title: "Member",
    permissionString: "documentMember;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 60,
  },
  {
    section: "Documents",
    title: "Recon",
    permissionString: "documentRecon;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 70,
  },
  {
    section: "Documents",
    title: "Dogfight",
    permissionString: "documentDogfight;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 80,
  },
  {
    section: "Documents",
    title: "Advanced Dogfight",
    permissionString: "documentAdvancedDogfight;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 90,
  },
  {
    section: "Documents",
    title: "Hands on Deck",
    permissionString: "documentHandsOnDeck;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 100,
  },
  {
    section: "Documents",
    title: "Engineering",
    permissionString: "documentEngineering;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 110,
  },
  {
    section: "Documents",
    title: "Boots on the Ground",
    permissionString: "documentBootsOnTheGround;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 120,
  },
  {
    section: "Documents",
    title: "Captain on the Bridge",
    permissionString: "documentCaptainOnTheBridge;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 130,
  },
  {
    section: "Documents",
    title: "Missiles",
    permissionString: "documentMissiles;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 140,
  },
  {
    section: "Documents",
    title: "Bombardment",
    permissionString: "documentBombardment;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 150,
  },
  {
    section: "Documents",
    title: "Interdict & Disable",
    permissionString: "documentInterdictAndDisable;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 160,
  },
  {
    section: "Documents",
    title: "Leadership",
    permissionString: "documentLeadership;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 170,
  },
  {
    section: "Documents",
    title: "Tech & Tactic",
    permissionString: "documentTechAndTactic;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 180,
  },
  {
    section: "Documents",
    title: "Frontline",
    permissionString: "documentFrontline;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 190,
  },
  {
    section: "Documents",
    title: "Lead the Pack",
    permissionString: "documentLeadThePack;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 200,
  },
  {
    section: "Documents",
    title: "Supervisor",
    permissionString: "documentSupervisor;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 210,
  },
  {
    section: "Documents",
    title: "Manager",
    permissionString: "documentManager;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 220,
  },
  {
    section: "Documents",
    title: "Salvage",
    permissionString: "documentSalvage;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 230,
  },
  {
    section: "Documents",
    title: "Mining",
    permissionString: "documentMining;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 240,
  },
  {
    section: "Documents",
    title: "Trade & Transport",
    permissionString: "documentTradeAndTransport;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 250,
  },
  {
    section: "Documents",
    title: "Scavenger",
    permissionString: "documentScavenger;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 260,
  },
  {
    section: "Documents",
    title: "Black Marketeer",
    permissionString: "documentMarketeer;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 270,
  },
  {
    section: "Documents",
    title: "Polaris",
    permissionString: "documentPolaris;read",
    tab: PermissionTab.Documents,
    group: PermissionGroup.Documents,
    order: 280,
  },

  {
    section: "Events",
    title: "Events lesen",
    permissionString: "event;read",
    tab: PermissionTab.Events,
    group: PermissionGroup.Events,
    order: 10,
  },
  {
    section: "Events",
    title: "Events erstellen",
    permissionString: "event;create",
    description:
      "Citizen mit dieser Berechtigung können eigene Events in der App erstellen und diese als Organisator verwalten.",
    tab: PermissionTab.Events,
    group: PermissionGroup.Events,
    order: 20,
  },
  {
    section: "Events",
    title: "Events verwalten",
    permissionString: "event;manage",
    tab: PermissionTab.Events,
    group: PermissionGroup.Events,
    order: 30,
  },
  {
    section: "Events",
    title: "Event-Vorlagen teilen",
    permissionString: "eventTemplateShare;manage",
    description:
      "Citizen mit dieser Berechtigung können die Event-Vorlagen, die sie besitzen oder verwalten, für Rollen freigeben.",
    tab: PermissionTab.Events,
    group: PermissionGroup.Events,
    order: 40,
  },
  // This permission controls nothing yet: the fleet of an event uses `orgFleet;read`.
  {
    section: "Events",
    title: "Event-Flotte lesen",
    permissionString: "eventFleet;read",
    tab: PermissionTab.Events,
    group: PermissionGroup.Events,
    order: 50,
  },
  {
    section: "Events",
    title: "Aufstellung - Posten verwalten",
    permissionString: "othersEventPosition;manage",
    description:
      "Citizen mit dieser Berechtigung können die Posten der Eventaufstellung bearbeiten, selbst wenn sie nicht Organisator des Events sind.",
    tab: PermissionTab.Events,
    group: PermissionGroup.Events,
    order: 60,
  },

  {
    section: "Fleet",
    title: "Gesamte Flotte einsehen",
    permissionString: "orgFleet;read",
    tab: PermissionTab.Fleet,
    group: PermissionGroup.Fleet,
    order: 10,
  },
  {
    section: "Fleet",
    title: "Schiffe anderer Citizen einsehen",
    permissionString: "otherShips;read",
    tab: PermissionTab.Fleet,
    group: PermissionGroup.Fleet,
    order: 20,
  },
  {
    section: "Fleet",
    title: "Eigene Schiffe verwalten",
    permissionString: "ship;manage",
    tab: PermissionTab.Fleet,
    group: PermissionGroup.Fleet,
    order: 30,
  },
  {
    section: "Fleet",
    title: "Schiffsmodelle verwalten",
    permissionString: "manufacturersSeriesAndVariants;manage",
    tab: PermissionTab.Fleet,
    group: PermissionGroup.Fleet,
    order: 40,
  },

  {
    section: "Karriere",
    title: "Karrierebäume verwalten",
    permissionString: "career;manage",
    description:
      "Nutzer mit dieser Berechtigung können unter Karriere → Einstellungen Karrierebäume anlegen, duplizieren, umbenennen, sortieren und löschen sowie deren Berechtigungen vergeben. Zusätzlich können sie jeden Karrierebaum lesen und bearbeiten.",
    tab: PermissionTab.Other,
    group: PermissionGroup.Other,
    order: 120,
  },

  {
    section: "Organisationen",
    title: "Organisation lesen",
    shortLabel: "Lesen",
    permissionString: "organization;read",
    tab: PermissionTab.Organizations,
    group: PermissionGroup.Organization,
    order: 10,
  },
  {
    section: "Organisationen",
    title: "Organisation erstellen",
    shortLabel: "Erstellen",
    permissionString: "organization;create",
    tab: PermissionTab.Organizations,
    group: PermissionGroup.Organization,
    order: 20,
  },
  {
    section: "Organisationen",
    title: "Organisation löschen",
    shortLabel: "Löschen",
    permissionString: "organization;delete",
    tab: PermissionTab.Organizations,
    group: PermissionGroup.Organization,
    order: 30,
  },
  {
    section: "Organisationen",
    title: "Organisationsmitglieder lesen",
    shortLabel: "Lesen",
    permissionString: "organizationMembership;read",
    description:
      'Nutzer mit dieser Berechtigung können Organisationsmitglieder sehen, die ihre Sichtbarkeit auf "Visible" gesetzt haben.',
    tab: PermissionTab.Organizations,
    group: PermissionGroup.OrganizationMembership,
    order: 40,
  },
  {
    section: "Organisationen",
    title: "Redacted Organisationsmitglieder lesen",
    shortLabel: "Lesen (Redacted)",
    permissionString: "organizationMembership;read;alsoVisibilityRedacted=true",
    description:
      'Nutzer mit dieser Berechtigung können Organisationsmitglieder sehen, die ihre Sichtbarkeit auf "Redacted" gesetzt haben.',
    tab: PermissionTab.Organizations,
    group: PermissionGroup.OrganizationMembership,
    order: 50,
  },
  {
    section: "Organisationen",
    title: "Organisationsmitglieder erstellen",
    shortLabel: "Erstellen",
    permissionString: "organizationMembership;create",
    description:
      "Nutzer mit dieser Berechtigung können Citizen einer Organisation hinzufügen. Diese Mitgliedschaften gelten erst mal als unbestätigt.",
    tab: PermissionTab.Organizations,
    group: PermissionGroup.OrganizationMembership,
    order: 60,
  },
  {
    section: "Organisationen",
    title: "Organisationsmitglieder löschen",
    shortLabel: "Löschen",
    permissionString: "organizationMembership;delete",
    description:
      "Nutzer mit dieser Berechtigung können Citizen aus einer Organisation entfernen.",
    tab: PermissionTab.Organizations,
    group: PermissionGroup.OrganizationMembership,
    order: 70,
  },
  {
    section: "Organisationen",
    title: "Organisationsmitglieder bestätigen",
    shortLabel: "Bestätigen",
    permissionString: "organizationMembership;confirm",
    description:
      "Nutzer mit dieser Berechtigung können die Mitgliedschaft eines Citizen in einer Organisation bestätigen.",
    tab: PermissionTab.Organizations,
    group: PermissionGroup.OrganizationMembership,
    order: 80,
  },

  {
    section: "Remote Control Program",
    title: "Remote Control Program nutzen",
    permissionString: "remoteControlProgram;use",
    description:
      "Die Runtime im Browser starten, eigene Daten für andere freigeben und freigegebene Daten lesen.",
    tab: PermissionTab.RemoteControlProgram,
    group: PermissionGroup.RemoteControlProgram,
    order: 10,
  },
  {
    section: "Remote Control Program",
    title: "Log Analyzer",
    permissionString: "logAnalyzer;read",
    description:
      "Das eigene Log und die Einträge lesen, die andere mit einer Live-Freigabe oder einer Verlaufsfreigabe teilen. Braucht zusätzlich „Remote Control Program nutzen“.",
    tab: PermissionTab.RemoteControlProgram,
    group: PermissionGroup.RemoteControlProgram,
    order: 20,
  },

  {
    section: "SILC",
    title: "Eigenen Kontostand lesen",
    permissionString: "silcBalanceOfCurrentCitizen;read",
    description:
      "Citizen mit dieser Berechtigung können ihren eigenen SILC-Kontostand einsehen.",
    tab: PermissionTab.Silc,
    group: PermissionGroup.Silc,
    order: 10,
  },
  {
    section: "SILC",
    title: "Alle Kontostände lesen",
    permissionString: "silcBalanceOfOtherCitizen;read",
    description:
      "Citizen mit dieser Berechtigung können die SILC-Kontostände aller Citizen einsehen.",
    tab: PermissionTab.Silc,
    group: PermissionGroup.Silc,
    order: 20,
  },
  {
    section: "SILC",
    title: "SINcome lesen",
    permissionString: "profitDistributionCycle;read",
    description: "Citizen mit dieser Berechtigung können die SINcome einsehen.",
    tab: PermissionTab.Silc,
    group: PermissionGroup.Silc,
    order: 30,
  },
  {
    section: "SILC",
    title: "SINcome verwalten",
    permissionString: "profitDistributionCycle;manage",
    description:
      "Citizen mit dieser Berechtigung können die SINcome verwalten.",
    tab: PermissionTab.Silc,
    group: PermissionGroup.Silc,
    order: 40,
  },
  {
    section: "SILC",
    title: "Eigene Transaktionen lesen",
    permissionString: "silcTransactionOfCurrentCitizen;read",
    description:
      "Citizen mit dieser Berechtigung können die SILC-Transaktionen zum eigenen Konto einsehen.",
    tab: PermissionTab.Silc,
    group: PermissionGroup.Silc,
    order: 50,
  },
  {
    section: "SILC",
    title: "Alle Transaktionen lesen",
    permissionString: "silcTransactionOfOtherCitizen;read",
    description:
      "Citizen mit dieser Berechtigung können die SILC-Transaktionen aller Citizen einsehen.",
    tab: PermissionTab.Silc,
    group: PermissionGroup.Silc,
    order: 60,
  },
  {
    section: "SILC",
    title: "Transaktionen erstellen",
    permissionString: "silcTransactionOfOtherCitizen;create",
    description:
      "Citizen mit dieser Berechtigung können SILC-Transaktionen erstellen.",
    tab: PermissionTab.Silc,
    group: PermissionGroup.Silc,
    order: 70,
  },
  {
    section: "SILC",
    title: "Transaktionen bearbeiten und löschen",
    permissionString: "silcTransactionOfOtherCitizen;manage",
    description:
      "Citizen mit dieser Berechtigung können SILC-Transaktionen bearbeiten und löschen.",
    tab: PermissionTab.Silc,
    group: PermissionGroup.Silc,
    order: 80,
  },
  {
    section: "SILC",
    title: "Einstellungen verwalten",
    permissionString: "silcSetting;manage",
    description:
      "Citizen mit dieser Berechtigung können SILC-Einstellungen bearbeiten.",
    tab: PermissionTab.Silc,
    group: PermissionGroup.Silc,
    order: 90,
  },

  {
    section: "Spynet",
    title: "Aktivität-Seite öffnen",
    shortLabel: "Aktivität",
    permissionString: "spynetActivity;read",
    description: "Ermöglicht das Aufrufen der Aktivität-Seite im Spynet.",
    tab: PermissionTab.Other,
    group: PermissionGroup.Spynet,
    order: 130,
  },
  {
    section: "Spynet",
    title: "Citizen-Seite öffnen",
    shortLabel: "Citizen",
    permissionString: "spynetCitizen;read",
    description: "Ermöglicht das Aufrufen der Citizen-Seite im Spynet.",
    tab: PermissionTab.Other,
    group: PermissionGroup.Spynet,
    order: 140,
  },
  {
    section: "Spynet",
    title: "Notizen-Seite öffnen",
    shortLabel: "Notizen",
    permissionString: "spynetNotes;read",
    description: "Ermöglicht das Aufrufen der Notizen-Seite im Spynet.",
    tab: PermissionTab.Other,
    group: PermissionGroup.Spynet,
    order: 150,
  },
  {
    section: "Spynet",
    title: "Sonstige-Seite öffnen",
    shortLabel: "Sonstige",
    permissionString: "spynetOther;read",
    description: "Ermöglicht das Aufrufen der Sonstige-Seite im Spynet.",
    tab: PermissionTab.Other,
    group: PermissionGroup.Spynet,
    order: 160,
  },

  {
    section: "Strafpunkte",
    title: "Alle Strafpunkte lesen",
    shortLabel: "Alle lesen",
    permissionString: "penaltyEntry;read",
    description:
      "Citizen mit dieser Berechtigung können Strafpunkte von anderen Citizen lesen.",
    tab: PermissionTab.PenaltyPoints,
    group: PermissionGroup.PenaltyPoints,
    order: 10,
  },
  {
    section: "Strafpunkte",
    title: "Strafpunkte eintragen",
    shortLabel: "Eintragen",
    permissionString: "penaltyEntry;create",
    description:
      "Citizen mit dieser Berechtigung können Strafpunkte bei anderen Citizen eintragen.",
    tab: PermissionTab.PenaltyPoints,
    group: PermissionGroup.PenaltyPoints,
    order: 20,
  },
  {
    section: "Strafpunkte",
    title: "Strafpunkte löschen",
    shortLabel: "Löschen",
    permissionString: "penaltyEntry;delete",
    description:
      "Citizen mit dieser Berechtigung können Strafpunkte bei anderen Citizen löschen. Dies sollte nur in Ausnahmefällen verwendet werden. Wenn Strafpunkte selbstständig ablaufen sollen, sollte stattdessen für den Eintrag ein Verfallsdatum angegeben werden.",
    tab: PermissionTab.PenaltyPoints,
    group: PermissionGroup.PenaltyPoints,
    order: 30,
  },
  {
    section: "Strafpunkte",
    title: "Eigene Strafpunkte lesen",
    shortLabel: "Eigene lesen",
    permissionString: "ownPenaltyEntry;read",
    description:
      "Citizen mit dieser Berechtigung können ihre eigenen Strafpunkte lesen.",
    tab: PermissionTab.PenaltyPoints,
    group: PermissionGroup.PenaltyPoints,
    order: 40,
  },

  {
    section: "Tasks",
    title: "Lesen - Öffentliche, personalisierte oder Gruppe",
    shortLabel: "Öffentlich, personalisiert oder Gruppe",
    permissionString: "task;read",
    description:
      "Citizen mit dieser Berechtigung können öffentliche Tasks lesen sowie personalisierte und Gruppen-Tasks, die ihnen zugewiesen sind.",
    tab: PermissionTab.Tasks,
    group: PermissionGroup.TaskRead,
    order: 10,
  },
  {
    section: "Tasks",
    title: "Lesen - Gelöschte",
    shortLabel: "Gelöscht",
    permissionString: "task;read;taskDeleted=1",
    description:
      "Citizen mit dieser Berechtigung können gelöschte Tasks lesen.",
    tab: PermissionTab.Tasks,
    group: PermissionGroup.TaskRead,
    order: 20,
  },
  {
    section: "Tasks",
    title: "Erstellen - Öffentlich",
    shortLabel: "Öffentlich",
    permissionString: "task;create",
    description:
      "Citizen mit dieser Berechtigung können einen öffentlichen Task erstellen, welcher von allen eingesehen und angenommen werden kann.",
    tab: PermissionTab.Tasks,
    group: PermissionGroup.TaskCreate,
    order: 30,
  },
  {
    section: "Tasks",
    title: "Erstellen - Personalisiert oder Gruppe",
    shortLabel: "Personalisiert oder Gruppe",
    permissionString: `task;create;taskVisibility=${TaskVisibility.PERSONALIZED}`,
    description:
      "Citizen mit dieser Berechtigung können einen personalisierten oder Gruppen-Task erstellen.",
    tab: PermissionTab.Tasks,
    group: PermissionGroup.TaskCreate,
    order: 40,
  },
  {
    section: "Tasks",
    title: "Erstellen - Mit neuen SILC",
    shortLabel: "Mit neuen SILC",
    permissionString: `task;create;taskVisibility=${TaskVisibility.PERSONALIZED};taskRewardType=${TaskRewardType.NEW_SILC}`,
    description:
      "Citizen mit dieser Berechtigung können einen personalisierten oder Gruppen-Task erstellen, welcher neue SILC als Belohnung hat. Bei solchen Tasks brauchen sie diese Berechtigung auch, um die Belohnung oder die Anzahl der Erfüllungen zu ändern oder eine Erfüllung zurückzunehmen.",
    tab: PermissionTab.Tasks,
    group: PermissionGroup.TaskCreate,
    order: 50,
  },
  {
    section: "Tasks",
    title: "Verwalten",
    permissionString: "task;manage",
    description:
      "Citizen mit dieser Berechtigung können alle Arten von Tasks einsehen, erstellen und bearbeiten.",
    tab: PermissionTab.Tasks,
    group: PermissionGroup.TaskManage,
    order: 60,
  },

  {
    section: "Wiki",
    title: "Seiten auf oberster Ebene erstellen",
    permissionString: "wiki;create",
    description:
      "Citizen mit dieser Berechtigung können Seiten auf der obersten Ebene erstellen. Unterseiten können unabhängig davon von allen erstellt werden, die die übergeordnete Seite bearbeiten dürfen.",
    tab: PermissionTab.Wiki,
    group: PermissionGroup.Wiki,
    order: 10,
  },
  {
    section: "Wiki",
    title: "Verwalten",
    permissionString: "wiki;manage",
    description:
      "Citizen mit dieser Berechtigung können die Wiki-Einstellungen bearbeiten und alle Seiten unabhängig von deren Berechtigungen lesen, bearbeiten und verwalten.",
    tab: PermissionTab.Wiki,
    group: PermissionGroup.Wiki,
    order: 20,
  },

  {
    section: "Sonstiges",
    title: "Anmelden",
    permissionString: "login;manage",
    tab: PermissionTab.Other,
    group: PermissionGroup.Other,
    order: 10,
  },
  {
    section: "Sonstiges",
    title: "Gesperrt",
    permissionString: "login;negate",
    description: "Negiert Anmelden anderer Rollen",
    tab: PermissionTab.Other,
    group: PermissionGroup.Other,
    order: 20,
  },
  {
    section: "Sonstiges",
    title: "Benutzer lesen",
    permissionString: "user;read",
    tab: PermissionTab.Other,
    group: PermissionGroup.Other,
    order: 30,
  },
  {
    section: "Sonstiges",
    title: "Datenschutzerklärung bestätigen",
    permissionString: "user;manage",
    tab: PermissionTab.Other,
    group: PermissionGroup.Other,
    order: 40,
  },
  {
    section: "Sonstiges",
    title: "Rollen inkl. Berechtigungen verwalten",
    permissionString: "role;manage",
    tab: PermissionTab.Other,
    group: PermissionGroup.Other,
    order: 50,
  },
  {
    section: "Sonstiges",
    title: "MCP-Server nutzen",
    permissionString: "mcp;use",
    description:
      "KI-Clients wie Claude mit SAM verbinden. Die Clients arbeiten mit den Berechtigungen des Benutzers.",
    tab: PermissionTab.Other,
    group: PermissionGroup.Other,
    order: 60,
  },
  {
    section: "Sonstiges",
    title: "Globale Statistiken lesen",
    permissionString: "globalStatistics;read",
    description:
      "Das Dashboard der Statistiken zeigt alle Rollen, auch Rollen, die der Benutzer nicht sehen darf. Die MCP-Tools geben nur die sichtbaren Rollen.",
    tab: PermissionTab.Other,
    group: PermissionGroup.Other,
    order: 80,
  },
  {
    section: "Sonstiges",
    title: "System Log lesen",
    permissionString: "systemLog;read",
    description:
      "⚠️ Benutzer mit dieser Berechtigung können vertrauliche Informationen und personenbezogene Daten (PII) einsehen. Diese Berechtigung sollte nur einem sehr begrenzten Personenkreis gewährt werden.",
    tab: PermissionTab.Other,
    group: PermissionGroup.Other,
    order: 70,
  },
  {
    section: "Sonstiges",
    title: "Uploads verwalten",
    permissionString: "upload;manage",
    description:
      "Zeigt in der Uploads-App die Uploads aller Benutzer inkl. Urheber an und erlaubt das Löschen beliebiger Uploads.",
    tab: PermissionTab.Other,
    group: PermissionGroup.Other,
    order: 90,
  },
  {
    section: "Sonstiges",
    title: "Benachrichtigungen",
    permissionString: "manualNotification;manage",
    description:
      "Benachrichtigungen mit eigenem Titel und Text an Citizens oder Rollen senden und die gesendeten Benachrichtigungen einsehen.",
    tab: PermissionTab.Other,
    group: PermissionGroup.Other,
    order: 100,
  },
  {
    section: "Sonstiges",
    title: "Patches verwalten",
    permissionString: "gamePatch;manage",
    description:
      "Die LIVE-Patches von Star Citizen mit einem KI-Client wie Claude über den MCP-Server eintragen, ändern und löschen. Das Statistik-Dashboard, das aUEC Wallet und der Kalender zeigen diese Patches an.",
    tab: PermissionTab.Other,
    group: PermissionGroup.Other,
    order: 110,
  },
] as const satisfies readonly CatalogPermission[];

export type CatalogPermissionString =
  (typeof PERMISSION_CATALOG)[number]["permissionString"];

const CATALOG_PERMISSIONS_BY_STRING: ReadonlyMap<string, CatalogPermission> =
  new Map(
    PERMISSION_CATALOG.map((permission) => [
      permission.permissionString,
      permission,
    ]),
  );

export const isCatalogPermissionString = (
  value: string,
): value is CatalogPermissionString => CATALOG_PERMISSIONS_BY_STRING.has(value);

export const getPermissionDescription = (
  permissionString: CatalogPermissionString,
) => CATALOG_PERMISSIONS_BY_STRING.get(permissionString)?.description;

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
