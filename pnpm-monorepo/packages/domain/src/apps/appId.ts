/**
 * The integrated apps. The value is the slug of the app: the database stores
 * it in the key of a favorite (see `AppKeyNamespace`), thus a value must never
 * change. The app module `apps` configures each app (`INTEGRATED_APPS`).
 */
export enum AppId {
  Account = "account",
  AiAgents = "ai-agents",
  AuecWallet = "auec-wallet",
  AvatarCreator = "avatar-creator",
  Calendar = "calendar",
  Career = "career",
  Changelog = "changelog",
  CornerstoneImageBrowser = "cornerstone-image-browser",
  Dashboard = "dashboard",
  Documents = "documents",
  DogfightTrainer = "dogfight-trainer",
  Events = "events",
  Fleet = "fleet",
  GameMfd = "game-mfd",
  GameTelemetryInspector = "game-telemetry-inspector",
  Iam = "iam",
  LogAnalyzer = "log-analyzer",
  ManualNotifications = "manual-notifications",
  PenaltyPoints = "penalty-points",
  ProfitDistribution = "sincome",
  Silc = "silc",
  Spynet = "spynet",
  Statistics = "statistics",
  SystemLog = "system-log",
  Tasks = "tasks",
  Timezones = "timezones",
  Uploads = "uploads",
  Wiki = "wiki",
}

/** The display names of the apps */
export const APP_NAMES: Readonly<Record<AppId, string>> = {
  [AppId.Account]: "Account",
  [AppId.AiAgents]: "KI-Agenten",
  [AppId.AuecWallet]: "aUEC Wallet",
  [AppId.AvatarCreator]: "Avatar Creator",
  [AppId.Calendar]: "Kalender",
  [AppId.Career]: "Karriere",
  [AppId.Changelog]: "Changelog",
  [AppId.CornerstoneImageBrowser]: "Cornerstone Image Browser",
  [AppId.Dashboard]: "Dashboard",
  [AppId.Documents]: "Dokumente",
  [AppId.DogfightTrainer]: "Dogfight Trainer",
  [AppId.Events]: "Events",
  [AppId.Fleet]: "Flotte",
  [AppId.GameMfd]: "Game MFD",
  [AppId.GameTelemetryInspector]: "Game Telemetry Inspector",
  [AppId.Iam]: "IAM",
  [AppId.LogAnalyzer]: "Log Analyzer",
  [AppId.ManualNotifications]: "Benachrichtigungen",
  [AppId.PenaltyPoints]: "Strafpunkte",
  [AppId.ProfitDistribution]: "SINcome",
  [AppId.Silc]: "SILC",
  [AppId.Spynet]: "Spynet",
  [AppId.Statistics]: "Statistiken",
  [AppId.SystemLog]: "System Log",
  [AppId.Tasks]: "Tasks",
  [AppId.Timezones]: "Timezones",
  [AppId.Uploads]: "Uploads",
  [AppId.Wiki]: "Wiki",
};

export const APP_IDS: readonly AppId[] = Object.values(AppId);

export const isAppId = (value: string): value is AppId =>
  (APP_IDS as readonly string[]).includes(value);
