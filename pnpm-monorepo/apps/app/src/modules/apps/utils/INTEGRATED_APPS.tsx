import payslipScreenshot from "@/assets/payslip-screenshot.png";
import siloAnfrageScreenshot from "@/assets/silo-anfrage-screenshot.png";
import accountScreenshot from "@/modules/account/assets/screenshot.png";
import auecWalletScreenshot from "@/modules/auec-wallet/assets/screenshot.png";
import avatarCreatorScreenshot from "@/modules/avatar-creator/assets/screenshot.png";
import calendarScreenshot from "@/modules/calendar/assets/screenshot.png";
import careerScreenshot from "@/modules/career/assets/screenshot.png";
import {
  getMyReadableFlows,
  hasAnyReadableFlow,
} from "@/modules/career/queries/getMyReadableFlows";
import changelogScreenshot from "@/modules/changelog/assets/screenshot.png";
import cornerstoneImageBrowserScreenshot from "@/modules/cornerstone-image-browser/assets/screenshot.png";
import { cornerstoneImageBrowserItemTypes } from "@/modules/cornerstone-image-browser/utils/config";
import dashboardScreenshot from "@/modules/dashboard/assets/screenshot.png";
import documentsScreenshot from "@/modules/documents/assets/screenshot.png";
import dogfightTrainerScreenshot from "@/modules/dogfight-trainer/assets/screenshot.png";
import { hasEventTemplatesAccess } from "@/modules/event-templates/queries/hasEventTemplatesAccess";
import { EVENT_TEMPLATES_PATH } from "@/modules/event-templates/utils/eventTemplateConstraints";
import eventsScreenshot from "@/modules/events/assets/screenshot.png";
import fleetScreenshot from "@/modules/fleet/assets/screenshot.png";
import gameMfdScreenshot from "@/modules/game-mfd/assets/screenshot.png";
import gameTelemetryInspectorScreenshot from "@/modules/game-telemetry-inspector/assets/screenshot.png";
import iamScreenshot from "@/modules/iam/assets/screenshot.png";
import logAnalyzerScreenshot from "@/modules/log-analyzer/assets/screenshot.png";
import penaltyPointsScreenshot from "@/modules/penalty-points/assets/screenshot.png";
import profitDistributionScreenshot from "@/modules/profit-distribution/assets/screenshot.png";
import silcScreenshot from "@/modules/silc/assets/screenshot.png";
import spynetScreenshot from "@/modules/spynet/assets/screenshot.png";
import tasksScreenshot from "@/modules/tasks/assets/screenshot.png";
import timezonesScreenshot from "@/modules/timezones/assets/screenshot.png";
import wikiScreenshot from "@/modules/wiki/assets/screenshot.png";
import { getOpenWikiPageReportCount } from "@/modules/wiki/queries/getOpenWikiPageReportCount";
import {
  canUseRemoteControlProgram,
  type Actor,
} from "@sam-monorepo/application";
import { AppId, ReadMarkerSubject } from "@sam-monorepo/domain";
import { AiOutlineForm } from "react-icons/ai";
import {
  FaBookOpen,
  FaBullhorn,
  FaCalendarAlt,
  FaCamera,
  FaChartLine,
  FaClock,
  FaExternalLinkAlt,
  FaHome,
  FaLock,
  FaPiggyBank,
  FaRobot,
  FaShoppingBasket,
  FaTools,
  FaUser,
} from "react-icons/fa";
import {
  FaBarsProgress,
  FaCodePullRequest,
  FaFileArrowUp,
  FaFileInvoiceDollar,
  FaGaugeHigh,
  FaSatelliteDish,
  FaScaleBalanced,
  FaTableList,
  FaWallet,
} from "react-icons/fa6";
import { IoDocuments } from "react-icons/io5";
import { MdEvent, MdTaskAlt, MdWorkspaces } from "react-icons/md";
import { RiSpyFill } from "react-icons/ri";
import { TbMilitaryRank } from "react-icons/tb";
import {
  CreateCitizenForm,
  CreateEventForm,
  CreateEventTemplateForm,
  CreateFlowForm,
  CreateGameMfdDashboardForm,
  CreateManualNotificationForm,
  CreateOrganizationForm,
  CreatePenaltyEntryForm,
  CreateProfitDistributionCycleForm,
  CreateRoleForm,
  CreateShipForm,
  CreateSilcTransactionForm,
  CreateTaskForm,
  CreateWikiPageGlobalForm,
} from "./createFormComponents";
import {
  AppTag,
  CommandMenuPage,
  CreateFormId,
  CreateFormWidth,
  type AppAccessRule,
  type ExternalAppDefinition,
  type IntegratedApps,
} from "./types";

const hasCitizen = (actor: Actor) => actor.citizen !== null;

/**
 * The aUEC Wallet, the Game MFD, the Game Telemetry Inspector and the Log
 * Analyzer are consumer apps of the Remote Control Program (decision 24 of
 * the program)
 */
const REMOTE_CONTROL_PROGRAM_ACCESS: AppAccessRule = {
  check: canUseRemoteControlProgram,
};

const CAREER_MANAGE_ACCESS: AppAccessRule = {
  permissionStrings: ["career;manage"],
};

const ROLE_MANAGE_ACCESS: AppAccessRule = {
  permissionStrings: ["role;manage"],
};

const WIKI_MANAGE_ACCESS: AppAccessRule = {
  permissionStrings: ["wiki;manage"],
};

const MCP_ACCESS: AppAccessRule = { permissionStrings: ["mcp;use"] };

const EVENT_TEMPLATES_ACCESS: AppAccessRule = {
  check: () => hasEventTemplatesAccess(),
};

/**
 * Each integrated app, completely: a new app is one entry. Do not change an
 * id, see `AppId`.
 *
 * The access rule of an app is the gate of all its pages
 * (`authorizeAppPage()`) apart from the pages of its page rules, thus it lets
 * in everybody who may use one of these pages. The pages check their own
 * items. A create form has its own rule, independent of the access to its
 * app.
 */
export const INTEGRATED_APPS: IntegratedApps = {
  [AppId.Account]: {
    id: AppId.Account,
    href: "/app/account",
    imageSrc: accountScreenshot,
    icon: <FaUser />,
    description: "Einstellungen zu deinem Account",
    tags: [AppTag.System],
    featured: false,
    access: {},
    commandMenu: { keywords: [], subEntries: null },
    navigation: [
      {
        title: "Profil",
        url: "/app/account/profile",
        access: { check: hasCitizen },
      },
      /** The seasonal themes are switched off for each citizen */
      {
        title: "Darstellung",
        url: "/app/account/appearance",
        access: { check: hasCitizen },
      },
      { title: "Benachrichtigungen", url: "/app/account/notifications" },
      { title: "Sitzungen", url: "/app/account/sessions" },
      {
        title: "Analytics",
        url: "/app/account/analytics",
        access: { permissionStrings: ["analytics;manage"] },
      },
    ],
    createForms: [],
    badgeSources: [],
  },
  [AppId.AuecWallet]: {
    id: AppId.AuecWallet,
    href: "/app/auec-wallet",
    imageSrc: auecWalletScreenshot,
    icon: <FaWallet />,
    description:
      "Verlauf deines Kontostands in Star Citizen mit Einnahmen, Ausgaben und Gewinn",
    tags: [AppTag.Economics, AppTag.RemoteControlProgram],
    featured: false,
    access: REMOTE_CONTROL_PROGRAM_ACCESS,
    commandMenu: {
      keywords: ["Kontostand", "Geld", "Einnahmen", "Ausgaben"],
      subEntries: null,
    },
    navigation: [],
    createForms: [],
    badgeSources: [],
  },
  [AppId.AvatarCreator]: {
    id: AppId.AvatarCreator,
    href: "/app/avatar-creator",
    imageSrc: avatarCreatorScreenshot,
    icon: <FaCamera />,
    description:
      "Verziere deinen Avatar mit dem offiziellen Sinister Incorporated-Rahmen",
    tags: [],
    featured: false,
    access: {},
    commandMenu: { keywords: [], subEntries: null },
    navigation: [],
    createForms: [],
    badgeSources: [],
  },
  [AppId.Changelog]: {
    id: AppId.Changelog,
    href: "/app/changelog",
    imageSrc: changelogScreenshot,
    icon: <FaCodePullRequest />,
    description: "Übersicht der letzten Änderungen im SAM",
    tags: [AppTag.System],
    featured: false,
    access: {},
    commandMenu: { keywords: ["Changelog", "Updates"], subEntries: null },
    navigation: [],
    createForms: [],
    badgeSources: [ReadMarkerSubject.ChangelogEntry],
  },
  [AppId.CornerstoneImageBrowser]: {
    id: AppId.CornerstoneImageBrowser,
    href: "/app/tools/cornerstone-image-browser",
    imageSrc: cornerstoneImageBrowserScreenshot,
    icon: <FaTools />,
    description:
      "Stellt die Bilder von Cornerstone nebeneinander dar, um sie visuell einfach vergleichen zu können.",
    tags: [AppTag.Fun],
    featured: false,
    access: {},
    commandMenu: {
      keywords: [],
      subEntries: cornerstoneImageBrowserItemTypes.map((itemType) => ({
        label: itemType.title,
        target: {
          href: `/app/tools/cornerstone-image-browser/${itemType.page}`,
        },
      })),
    },
    navigation: [
      {
        title: "Alle Kategorien",
        url: "/app/tools/cornerstone-image-browser",
      },
    ],
    createForms: [],
    badgeSources: [],
  },
  [AppId.Dashboard]: {
    id: AppId.Dashboard,
    href: "/app/dashboard",
    imageSrc: dashboardScreenshot,
    icon: <FaHome />,
    description: "Übersicht mit aktuellen Informationen",
    tags: [],
    featured: true,
    access: {},
    commandMenu: {
      keywords: ["Dashboard", "Startseite", "Homepage"],
      subEntries: null,
    },
    navigation: [],
    createForms: [],
    badgeSources: [],
  },
  [AppId.DogfightTrainer]: {
    id: AppId.DogfightTrainer,
    href: "/app/dogfight-trainer",
    imageSrc: dogfightTrainerScreenshot,
    icon: <FaTools />,
    description:
      "Zeige deinen Dogfight Skill in unserer Hommage an den Klassiker, Asteroids. Achte darauf was du abschießt!",
    tags: [AppTag.Fun],
    featured: false,
    access: {},
    commandMenu: {
      keywords: ["Dogfight Trainer", "Asteroids"],
      subEntries: null,
    },
    navigation: [
      {
        icon: <FaExternalLinkAlt />,
        title: "In einem neuen Tab öffnen",
        url: "/dogfight-trainer",
        external: true,
      },
    ],
    createForms: [],
    badgeSources: [],
  },
  [AppId.Documents]: {
    id: AppId.Documents,
    href: "/app/documents",
    imageSrc: documentsScreenshot,
    icon: <IoDocuments />,
    description: "Alles was du zu deinem nächsten Zertifikat wissen möchtest",
    tags: [],
    featured: true,
    access: {},
    commandMenu: {
      keywords: ["Dokumente", "Documents", "Dateien"],
      subEntries: null,
    },
    navigation: [{ title: "Alle Dokumente", url: "/app/documents" }],
    createForms: [],
    badgeSources: [],
  },
  [AppId.Events]: {
    id: AppId.Events,
    href: "/app/events",
    imageSrc: eventsScreenshot,
    icon: <MdEvent />,
    description: "Übersicht aller anstehenden und vergangenen Events",
    tags: [],
    featured: true,
    access: { permissionStrings: ["event;read"] },
    /**
     * A role-shared editor of a template uses the templates without
     * `event;read`. The pages of one template check only the template (see
     * `findEventTemplateDetails()`): the owner of a deleted template restores
     * it also without `event;create` and without another visible template.
     * The first page rule that contains the page wins.
     */
    pageRules: [
      { path: `${EVENT_TEMPLATES_PATH}/[templateId]`, access: {} },
      { path: EVENT_TEMPLATES_PATH, access: EVENT_TEMPLATES_ACCESS },
    ],
    commandMenu: { keywords: ["Events", "Veranstaltungen"], subEntries: null },
    navigation: [
      { title: "Alle Events", url: "/app/events" },
      {
        title: "Vorlagen",
        url: EVENT_TEMPLATES_PATH,
        access: EVENT_TEMPLATES_ACCESS,
      },
    ],
    createForms: [
      {
        id: CreateFormId.Event,
        label: "Event",
        heading: "Neues Event",
        width: CreateFormWidth.Narrow,
        access: { permissionStrings: ["event;create"] },
        form: CreateEventForm,
      },
      /** Same gate as creating an event: a template is a blueprint of one */
      {
        id: CreateFormId.EventTemplate,
        label: "Event-Vorlage",
        heading: "Neue Event-Vorlage",
        width: CreateFormWidth.Narrow,
        access: { permissionStrings: ["event;create"] },
        form: CreateEventTemplateForm,
      },
    ],
    badgeSources: [ReadMarkerSubject.Event],
  },
  [AppId.Fleet]: {
    id: AppId.Fleet,
    href: "/app/fleet",
    imageSrc: fleetScreenshot,
    icon: <MdWorkspaces />,
    description:
      "Verwalte deine Schiffe und erhalte eine Übersicht über unsere Org-Flotte",
    tags: [],
    featured: true,
    access: {
      permissionStrings: [
        "orgFleet;read",
        "ship;manage",
        "otherShips;read",
        "manufacturersSeriesAndVariants;manage",
      ],
    },
    commandMenu: {
      keywords: ["Flotte", "Fleet", "Schiffe", "Ships", "Overview"],
      subEntries: null,
    },
    navigation: [
      {
        title: "Organisation",
        url: "/app/fleet/org",
        access: { permissionStrings: ["orgFleet;read"] },
      },
      {
        title: "Meine Schiffe",
        url: "/app/fleet/my-ships",
        access: { permissionStrings: ["ship;manage"] },
      },
      {
        title: "Änderungen",
        url: "/app/fleet/changes",
        access: { permissionStrings: ["otherShips;read"] },
      },
      {
        title: "Einstellungen",
        url: "/app/fleet/settings/manufacturer",
        access: {
          permissionStrings: ["manufacturersSeriesAndVariants;manage"],
        },
      },
    ],
    createForms: [
      {
        id: CreateFormId.Ship,
        label: "Schiff",
        heading: "Schiff hinzufügen",
        width: CreateFormWidth.Narrow,
        access: { permissionStrings: ["ship;manage"] },
        form: CreateShipForm,
      },
    ],
    badgeSources: [],
  },
  [AppId.GameMfd]: {
    id: AppId.GameMfd,
    href: "/app/game-mfd",
    imageSrc: gameMfdScreenshot,
    icon: <FaGaugeHigh />,
    description:
      "Stell dir eigene Cockpit-Anzeigen mit Live-Daten und Aktionen aus dem Spiel zusammen",
    tags: [AppTag.RemoteControlProgram],
    featured: false,
    access: REMOTE_CONTROL_PROGRAM_ACCESS,
    commandMenu: {
      keywords: [
        "MFD",
        "HUD",
        "Dashboard",
        "Cockpit",
        "Anzeigen",
        "Instrumente",
        "Stream Deck",
      ],
      subEntries: null,
    },
    navigation: [{ title: "Alle Dashboards", url: "/app/game-mfd/dashboards" }],
    createForms: [
      {
        id: CreateFormId.GameMfdDashboard,
        label: "Game MFD Dashboard",
        heading: "Neues Dashboard",
        width: CreateFormWidth.Wide,
        access: REMOTE_CONTROL_PROGRAM_ACCESS,
        form: CreateGameMfdDashboardForm,
      },
    ],
    badgeSources: [],
  },
  [AppId.GameTelemetryInspector]: {
    id: AppId.GameTelemetryInspector,
    href: "/app/game-telemetry-inspector",
    // A placeholder: the screenshot of the aUEC Wallet
    imageSrc: gameTelemetryInspectorScreenshot,
    icon: <FaSatelliteDish />,
    description:
      "Alle Daten der Game Telemetry live ansehen und Aktionen im Spiel auslösen",
    tags: [AppTag.RemoteControlProgram],
    featured: false,
    access: REMOTE_CONTROL_PROGRAM_ACCESS,
    commandMenu: {
      keywords: ["Game Telemetry", "Live-Daten", "Aktionen", "Rohdaten"],
      subEntries: null,
    },
    navigation: [],
    createForms: [],
    badgeSources: [],
  },
  [AppId.ProfitDistribution]: {
    id: AppId.ProfitDistribution,
    href: "/app/sincome",
    imageSrc: profitDistributionScreenshot,
    icon: <FaPiggyBank />,
    description: "Mit SINcome machst du deine SILC zu Geld",
    tags: [AppTag.Economics],
    featured: true,
    access: { permissionStrings: ["profitDistributionCycle;read"] },
    commandMenu: { keywords: [], subEntries: null },
    navigation: [{ title: "Alle Zeiträume", url: "/app/sincome" }],
    createForms: [
      {
        id: CreateFormId.ProfitDistributionCycle,
        label: "SINcome-Zeitraum",
        heading: "Neuer SINcome-Zeitraum",
        width: CreateFormWidth.Narrow,
        access: { permissionStrings: ["profitDistributionCycle;create"] },
        form: CreateProfitDistributionCycleForm,
      },
    ],
    badgeSources: [],
  },
  [AppId.Iam]: {
    id: AppId.Iam,
    href: "/app/iam",
    imageSrc: iamScreenshot,
    icon: <FaLock />,
    description: "Übersicht und Verwaltung der Rollen und Benutzer.",
    tags: [AppTag.System],
    featured: false,
    access: { permissionStrings: ["role;manage", "user;read"] },
    commandMenu: {
      keywords: [],
      subEntries: [
        {
          label: "Benutzer",
          keywords: ["Users"],
          access: { permissionStrings: ["user;read"] },
          target: { href: "/app/iam/users" },
        },
        {
          label: "Berechtigungsmatrix",
          keywords: ["Berechtigungen", "Permissions"],
          access: ROLE_MANAGE_ACCESS,
          target: { href: "/app/iam/permission-matrix" },
        },
        {
          label: "Vererbungsmatrix",
          keywords: ["Vererbungen", "Inheritance"],
          access: ROLE_MANAGE_ACCESS,
          target: { href: "/app/iam/inheritance-matrix" },
        },
        {
          label: "Rollen",
          keywords: ["Berechtigungen", "Permissions"],
          access: ROLE_MANAGE_ACCESS,
          target: { href: "/app/iam/roles" },
        },
        {
          label: "Tags",
          keywords: ["Rollen-Tags", "Role tags"],
          access: ROLE_MANAGE_ACCESS,
          target: { href: "/app/iam/tags" },
        },
      ],
    },
    navigation: [
      { title: "Rollen", url: "/app/iam/roles", access: ROLE_MANAGE_ACCESS },
      { title: "Tags", url: "/app/iam/tags", access: ROLE_MANAGE_ACCESS },
      {
        title: "Berechtigungsmatrix",
        url: "/app/iam/permission-matrix",
        access: ROLE_MANAGE_ACCESS,
      },
      {
        title: "Vererbungsmatrix",
        url: "/app/iam/inheritance-matrix",
        access: ROLE_MANAGE_ACCESS,
      },
      {
        title: "Einstellungen",
        url: "/app/iam/settings",
        access: ROLE_MANAGE_ACCESS,
      },
      {
        title: "Benutzer",
        url: "/app/iam/users",
        access: { permissionStrings: ["user;read"] },
      },
    ],
    createForms: [
      {
        id: CreateFormId.Role,
        label: "Rolle",
        heading: "Neue Rolle",
        width: CreateFormWidth.Narrow,
        access: ROLE_MANAGE_ACCESS,
        form: CreateRoleForm,
      },
    ],
    badgeSources: [],
  },
  [AppId.Calendar]: {
    id: AppId.Calendar,
    href: "/app/calendar",
    imageSrc: calendarScreenshot,
    icon: <FaCalendarAlt />,
    description:
      "Deine Termine auf einen Blick: Events, Geburtstage, Fristen und mehr",
    tags: [],
    featured: false,
    /** Each entry type keeps the read rule of its source */
    access: {},
    commandMenu: {
      keywords: ["Kalender", "Calendar", "Termine", "Geburtstage"],
      subEntries: null,
    },
    navigation: [],
    createForms: [],
    badgeSources: [],
  },
  [AppId.Career]: {
    id: AppId.Career,
    href: "/app/career",
    imageSrc: careerScreenshot,
    icon: <TbMilitaryRank />,
    description:
      "Org-interner Karrierebaum in unseren Bereichen Security und Economics",
    tags: [AppTag.Security, AppTag.Economics],
    featured: true,
    /**
     * The access to a flow is in a table. `career;manage` gives read on each
     * flow, and the settings also while no flow exists.
     */
    access: {
      check: async (actor) =>
        actor.authorize("career", "manage") || (await hasAnyReadableFlow()),
    },
    commandMenu: {
      keywords: ["Karriere", "Career", "Laufbahn"],
      subEntries: null,
    },
    navigation: [
      {
        load: async () =>
          (await getMyReadableFlows()).map((flow) => ({
            title: flow.name,
            url: `/app/career/${flow.slug}`,
          })),
      },
      {
        title: "Einstellungen",
        url: "/app/career/settings",
        access: CAREER_MANAGE_ACCESS,
      },
    ],
    createForms: [
      {
        id: CreateFormId.Flow,
        label: "Karrierebaum",
        heading: "Neuer Karrierebaum",
        width: CreateFormWidth.Narrow,
        access: CAREER_MANAGE_ACCESS,
        form: CreateFlowForm,
      },
    ],
    badgeSources: [],
  },
  [AppId.LogAnalyzer]: {
    id: AppId.LogAnalyzer,
    href: "/app/tools/log-analyzer",
    imageSrc: logAnalyzerScreenshot,
    icon: <FaTools />,
    description:
      "Wertet die Game Logs von Star Citizen aus um wichtige Ereignisse zu erkennen.",
    tags: [AppTag.Security, AppTag.RemoteControlProgram],
    featured: false,
    access: {
      ...REMOTE_CONTROL_PROGRAM_ACCESS,
      permissionStrings: ["logAnalyzer;read"],
    },
    commandMenu: { keywords: [], subEntries: null },
    navigation: [],
    createForms: [],
    badgeSources: [],
  },
  [AppId.ManualNotifications]: {
    id: AppId.ManualNotifications,
    href: "/app/manual-notifications",
    imageSrc: null,
    icon: <FaBullhorn />,
    description: "Benachrichtigungen an Citizens oder Rollen senden",
    tags: [AppTag.System],
    featured: false,
    access: { permissionStrings: ["manualNotification;manage"] },
    commandMenu: {
      keywords: ["Benachrichtigungen", "Notifications"],
      subEntries: null,
    },
    navigation: [],
    createForms: [
      {
        id: CreateFormId.ManualNotification,
        label: "Benachrichtigung",
        heading: "Neue Benachrichtigung",
        width: CreateFormWidth.Wide,
        access: { permissionStrings: ["manualNotification;manage"] },
        form: CreateManualNotificationForm,
      },
    ],
    badgeSources: [],
  },
  [AppId.AiAgents]: {
    id: AppId.AiAgents,
    href: "/app/ai-agents",
    imageSrc: null,
    icon: <FaRobot />,
    description:
      "Verbinde KI-Clients wie Claude oder ChatGPT mit SAM, installiere das Plugin und die Skills und wähle die Tools",
    tags: [AppTag.System],
    featured: false,
    access: MCP_ACCESS,
    commandMenu: {
      keywords: [
        "MCP",
        "KI",
        "AI",
        "Agenten",
        "Plugin",
        "Skills",
        "Claude",
        "ChatGPT",
        "Codex",
      ],
      subEntries: null,
    },
    navigation: [
      { title: "Übersicht", url: "/app/ai-agents" },
      { title: "Plugin für Claude", url: "/app/ai-agents/claude-plugin" },
      { title: "Manuell", url: "/app/ai-agents/manual" },
      { title: "Verbundene Clients", url: "/app/ai-agents/clients" },
    ],
    createForms: [],
    badgeSources: [],
  },
  [AppId.Silc]: {
    id: AppId.Silc,
    href: "/app/silc",
    imageSrc: silcScreenshot,
    icon: <FaPiggyBank />,
    description: "Übersicht und Verwaltung von SILC",
    tags: [AppTag.Economics],
    featured: false,
    access: {
      permissionStrings: [
        "silcBalanceOfOtherCitizen;read",
        "silcTransactionOfOtherCitizen;read",
        "silcSetting;manage",
      ],
    },
    commandMenu: { keywords: [], subEntries: null },
    navigation: [
      {
        title: "Dashboard",
        url: "/app/silc/dashboard",
        access: { permissionStrings: ["silcBalanceOfOtherCitizen;read"] },
      },
      {
        title: "Transaktionen",
        url: "/app/silc/transactions",
        access: { permissionStrings: ["silcTransactionOfOtherCitizen;read"] },
      },
      {
        title: "Einstellungen",
        url: "/app/silc/settings",
        access: { permissionStrings: ["silcSetting;manage"] },
      },
    ],
    createForms: [
      {
        id: CreateFormId.SilcTransaction,
        label: "SILC-Transaktion",
        heading: "Neue SILC-Transaktion",
        width: CreateFormWidth.Narrow,
        access: { permissionStrings: ["silcTransactionOfOtherCitizen;create"] },
        form: CreateSilcTransactionForm,
      },
    ],
    badgeSources: [],
  },
  [AppId.Statistics]: {
    id: AppId.Statistics,
    href: "/app/statistics",
    imageSrc: null,
    icon: <FaChartLine />,
    description: "Diverse Statistiken zur Nutzung vom SAM",
    tags: [AppTag.System],
    featured: false,
    access: { permissionStrings: ["globalStatistics;read"] },
    commandMenu: { keywords: ["Charts", "Analytics"], subEntries: null },
    navigation: [],
    createForms: [],
    badgeSources: [],
  },
  [AppId.Spynet]: {
    id: AppId.Spynet,
    href: "/app/spynet",
    imageSrc: spynetScreenshot,
    icon: <RiSpyFill />,
    description: "Übersicht und Verwaltung von Citizen und Organisations",
    tags: [AppTag.Security],
    featured: true,
    /** Each permission opens at least one tab */
    access: {
      permissionStrings: [
        "citizen;read",
        "spynetActivity;read",
        "noteType;manage",
        "classificationLevel;manage",
      ],
    },
    /** No tab lists the organizations, but links and the search open them */
    pageRules: [
      {
        path: "/app/spynet/organization",
        access: { permissionStrings: ["organization;read"] },
      },
    ],
    commandMenu: {
      keywords: [],
      subEntries: (actor) => [
        ...(actor.citizen
          ? [
              {
                label: "Mein Profil",
                access: { permissionStrings: ["citizen;read"] },
                target: { href: `/app/spynet/citizen/${actor.citizen.id}` },
              },
            ]
          : []),
        {
          label: "Spynet durchsuchen",
          keywords: ["Profil suchen", "Citizen", "Organisationen", "Notizen"],
          access: {
            permissionStrings: ["citizen;read", "organization;read"],
          },
          target: { page: CommandMenuPage.SpynetSearch },
        },
      ],
    },
    navigation: [
      {
        title: "Aktivität",
        url: "/app/spynet/activity",
        access: { permissionStrings: ["spynetActivity;read"] },
      },
      {
        title: "Citizen",
        url: "/app/spynet/citizen",
        access: {
          permissionStrings: ["citizen;read"],
          check: (actor) => actor.authorize("spynetCitizen", "read"),
        },
      },
      {
        title: "Geburtstage",
        url: "/app/spynet/birthdays",
        access: { permissionStrings: ["citizen;read"] },
      },
      {
        title: "Notizen",
        url: "/app/spynet/notes",
        access: {
          permissionStrings: ["citizen;read"],
          check: (actor) => actor.authorize("spynetNotes", "read"),
        },
      },
      {
        title: "Sonstige",
        url: "/app/spynet/other",
        access: {
          permissionStrings: ["citizen;read"],
          check: (actor) => actor.authorize("spynetOther", "read"),
        },
      },
      {
        title: "Einstellungen",
        url: "/app/spynet/settings",
        access: {
          permissionStrings: ["noteType;manage", "classificationLevel;manage"],
        },
      },
    ],
    createForms: [
      {
        id: CreateFormId.Citizen,
        label: "Citizen",
        heading: "Neuer Citizen",
        width: CreateFormWidth.Narrow,
        access: { permissionStrings: ["citizen;create"] },
        form: CreateCitizenForm,
      },
      {
        id: CreateFormId.Organization,
        label: "Organisation",
        heading: "Neue Organisation",
        width: CreateFormWidth.Narrow,
        access: { permissionStrings: ["organization;create"] },
        form: CreateOrganizationForm,
      },
    ],
    badgeSources: [],
  },
  [AppId.PenaltyPoints]: {
    id: AppId.PenaltyPoints,
    href: "/app/penalty-points",
    imageSrc: penaltyPointsScreenshot,
    icon: <FaScaleBalanced />,
    description: "Übersicht und Verwaltung von Strafpunkten",
    tags: [],
    featured: false,
    access: { permissionStrings: ["penaltyEntry;read"] },
    commandMenu: {
      keywords: ["Strafpunkte", "Penalty Points"],
      subEntries: null,
    },
    navigation: [{ title: "Alle Strafpunkte", url: "/app/penalty-points" }],
    createForms: [
      {
        id: CreateFormId.PenaltyEntry,
        label: "Strafpunkte",
        heading: "Neue Strafpunkte",
        width: CreateFormWidth.Narrow,
        access: { permissionStrings: ["penaltyEntry;create"] },
        form: CreatePenaltyEntryForm,
      },
    ],
    badgeSources: [],
  },
  [AppId.SystemLog]: {
    id: AppId.SystemLog,
    href: "/app/system-log",
    imageSrc: null,
    icon: <FaTableList />,
    description: "Systemprotokoll aller Ereignisse",
    tags: [AppTag.System],
    featured: false,
    access: { permissionStrings: ["systemLog;read"] },
    commandMenu: { keywords: [], subEntries: null },
    navigation: [],
    createForms: [],
    badgeSources: [],
  },
  [AppId.Tasks]: {
    id: AppId.Tasks,
    href: "/app/tasks",
    imageSrc: tasksScreenshot,
    icon: <MdTaskAlt />,
    description: "Org-internes Quest System",
    tags: [],
    featured: true,
    access: { permissionStrings: ["task;read"] },
    commandMenu: {
      keywords: ["Tasks", "Aufgaben", "Quests"],
      subEntries: null,
    },
    navigation: [{ title: "Alle Tasks", url: "/app/tasks" }],
    createForms: [
      {
        id: CreateFormId.Task,
        label: "Task",
        heading: "Neuer Task",
        width: CreateFormWidth.Wide,
        access: { permissionStrings: ["task;create"] },
        form: CreateTaskForm,
      },
    ],
    badgeSources: [ReadMarkerSubject.Task],
  },
  [AppId.Timezones]: {
    id: AppId.Timezones,
    href: "/app/timezones",
    imageSrc: timezonesScreenshot,
    icon: <FaClock />,
    description:
      "Helfer für die Umrechnung von Zeiten zwischen verschiedenen Zeitzonen",
    tags: [],
    featured: false,
    access: {},
    commandMenu: { keywords: ["Timezones", "Zeitzonen"], subEntries: null },
    navigation: [],
    createForms: [],
    badgeSources: [],
  },
  [AppId.Uploads]: {
    id: AppId.Uploads,
    href: "/app/uploads",
    imageSrc: null,
    icon: <FaFileArrowUp />,
    description:
      "Übersicht der von dir hochgeladenen Dateien und wo sie verwendet werden",
    tags: [AppTag.System],
    featured: false,
    /** Everybody manages the own uploads */
    access: {},
    commandMenu: {
      keywords: ["Uploads", "Dateien", "Bilder", "Anhänge"],
      subEntries: null,
    },
    navigation: [],
    createForms: [],
    badgeSources: [],
  },
  [AppId.Wiki]: {
    id: AppId.Wiki,
    href: "/app/wiki",
    imageSrc: wikiScreenshot,
    icon: <FaBookOpen />,
    description: "Das Wissen der Organisation an einem Ort",
    tags: [],
    featured: true,
    /** The pages check the access to the wiki and to each page */
    access: {},
    commandMenu: {
      keywords: ["Wiki", "Hilfe", "Help", "Support", "Wissen"],
      subEntries: null,
    },
    navigation: [
      { title: "Startseite", url: "/app/wiki" },
      { title: "Papierkorb", url: "/app/wiki/trash" },
      {
        title: "Meldungen",
        url: "/app/wiki/reports",
        access: WIKI_MANAGE_ACCESS,
        count: getOpenWikiPageReportCount,
      },
      {
        title: "Einstellungen",
        url: "/app/wiki/settings",
        access: WIKI_MANAGE_ACCESS,
      },
    ],
    createForms: [
      {
        id: CreateFormId.WikiPage,
        label: "Wiki-Seite",
        heading: "Neue Seite",
        width: CreateFormWidth.Narrow,
        access: {},
        form: CreateWikiPageGlobalForm,
      },
    ],
    badgeSources: [],
  },
};

/**
 * Apps that other teams develop and operate outside of SAM. Do not change a
 * slug, see `AppKeyNamespace`.
 */
export const EXTERNAL_APPS: readonly ExternalAppDefinition[] = [
  {
    id: "cmfavc1fu0000eo9v2ff6bfh2",
    name: "SILO-Anfrage",
    slug: "silo-request",
    icon: <AiOutlineForm />,
    imageSrc: siloAnfrageScreenshot,
    description:
      "Hier kannst du Materialeinträge anmelden, aktuelle Angebote und Preislisten anfordern.",
    tags: [AppTag.Economics],
    featured: true,
    access: {},
    defaultPage: {
      iframeUrl:
        "https://docs.google.com/forms/d/e/1FAIpQLSeHEgpv4GmnZhu7MS2aQc9zgETWQw8tusJ7oaGLsyuHeD1LMw/viewform",
    },
    pages: [],
    createLinks: [
      {
        title: "SILO-Anfrage",
        slug: "",
      },
    ],
    team: [
      {
        handle: "Waffelkeks",
      },
    ],
  },
  {
    id: "mwibr68eokqvhw23c3r7msih",
    name: "Scrapper's Codex",
    slug: "scrappers-codex",
    icon: <FaShoppingBasket />,
    imageSrc: null,
    description:
      "Verkaufe einfach und schnell deinen Loot gewinnbringend über den Schwarzmarkt der Org",
    tags: [AppTag.Economics],
    featured: true,
    access: {},
    defaultPage: {
      iframeUrl:
        "https://docs.google.com/spreadsheets/d/1W0vy49cM3f6v-OeDrvxB79fd-EUmAxHttJHqOurezvg",
    },
    pages: [],
    createLinks: [],
    team: [
      {
        handle: "Salbei",
      },
      {
        handle: "Waffelkeks",
      },
    ],
  },
  {
    id: "dicld2d3ciqvi3fs6i5jxw60",
    name: "Projekte",
    slug: "projects",
    icon: <FaBarsProgress />,
    imageSrc: null,
    description: "Verfolge den Fortschritt unserer Org-internen Projekte",
    tags: [AppTag.Economics],
    featured: false,
    access: {},
    defaultPage: {
      iframeUrl:
        "https://script.google.com/macros/s/AKfycbwDnz0ooW3_sTLz-y7zSJsNJMyEbzpm-2BdJnmSNCdr9Rxk8171Z60Xj5ACgqNCnlEjrg/exec",
    },
    pages: [],
    createLinks: [],
    team: [
      {
        handle: "GeronBraginson",
      },
      {
        handle: "Redilian",
      },
    ],
  },
  {
    id: "j9u0oufr7x52vcfn352ec15j",
    name: "SC Payslip",
    slug: "payslip",
    icon: <FaFileInvoiceDollar />,
    imageSrc: payslipScreenshot,
    description:
      "Teile den Gewinn deiner Crew fair auf und erfahre, wer wem wie viel aUEC überweisen muss",
    tags: [AppTag.Economics],
    featured: false,
    access: {},
    defaultPage: {
      iframeUrl: "https://payslip.cheesy.cloud/",
    },
    pages: [],
    createLinks: [],
    team: [
      {
        handle: "Mittelalter_Gouda",
      },
    ],
    iframeAllow: "clipboard-write",
  },
];
