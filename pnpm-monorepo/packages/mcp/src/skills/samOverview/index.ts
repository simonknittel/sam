import type { SkillDefinition } from "../../skillDefinition.js";
import { ToolGroup } from "../../toolGroup.js";
import { formatToolNames } from "../formatToolNames.js";
import { eventsReference } from "./eventsReference.js";
import { fleetReference } from "./fleetReference.js";
import { gameMfdReference } from "./gameMfdReference.js";
import { silcAndSincomeReference } from "./silcAndSincomeReference.js";
import { spynetReference } from "./spynetReference.js";
import { tasksReference } from "./tasksReference.js";
import { wikiReference } from "./wikiReference.js";

export const samOverviewSkill: SkillDefinition = {
  name: "sam-overview",
  description:
    "Explains SAM, its apps and their concepts and processes. Use it when the user asks what an app does, where a feature is or how a process works, and before you use the tools of an unknown app.",
  instructions: `# SAM overview

SAM (Sinister Administration Module) is the internal tooling, ERP and CRM of our Star Citizen organization. It consists of various tools for managing our organization.

- Members sign in with their Discord account.
- Most content is German.

## Basic concepts

- **Citizen and user**: a citizen is a Star Citizen player in SAM, a member or not. A user is a login. SAM links a user to the citizen with the same confirmed Discord ID. Most apps work with citizens.
- **Roles and permissions**: each app and each action needs permissions from the roles of the citizen. The skill \`sam-permissions\` explains them.
- **Access**: a user must be a member of the Discord server of the organization. A new user must confirm their email address and needs the clearance from Human Resources.
- **SILC**: the internal currency of the organization. Members earn it, for example with tasks, and SINcome turns it into aUEC, the money of Star Citizen.
- **Notifications**: SAM notifies members in the app and with web push, for example about new events, tasks or roles. The notification center of the app (the bell) has an inbox and an archive; \`list_my_notifications\` and \`update_notification\` read and change them. Each user can switch off web push per kind and the automatic opening of the inbox on \`/app/account/notifications\`.
- **Search**: Ctrl+K in the web app and the tool \`search\` find the content of all apps that the user can access. New and changed content is found after a few minutes. Ctrl+K leaves out past events and closed tasks: the tool finds them, and on \`/app/search\` a filter shows either the current content or only them. Ctrl+K has an own page for the content of the Spynet ("Spynet durchsuchen"), and the wiki has an own search field.
- **System log**: the changes and each call of a read tool of this server write an entry to the system log (audit log).
- **Game patches**: the releases of the patches of Star Citizen on the LIVE servers, with the version, an optional name, the release time and a wipe mark. The statistics dashboard, the aUEC Wallet and the calendar show them. The web app has no page to change them. Tools: ${formatToolNames(ToolGroup.GamePatches)}; the writes need \`gamePatch;manage\`.

## Apps

The paths are on the host of this MCP server. \`/app/apps\` lists all apps of the user. The column "Tools" gives the tool groups of this server for the app (\`get_user\` without a user id gives the groups of this client). For an app without tools, send the user to the web app.

| App | Path | Purpose | Tools |
| --- | --- | --- | --- |
| Dashboard | \`/app/dashboard\` | Start page with the calendar, the tasks, the own profile and a wiki page | – |
| Kalender | \`/app/calendar\` | All dated entries that the user may see: events, birthdays, deadlines of own tasks, own SILC salaries, SINcome phase ends, expiry of own penalty points, seasonal events and game patches | – |
| Spynet | \`/app/spynet\` | Intelligence database: citizens, organizations and notes. See [references/spynet.md](references/spynet.md). | ${ToolGroup.Spynet} |
| IAM | \`/app/iam\` | Roles, role tags (groups of roles), permission matrix, inheritance matrix and users. See the skill \`sam-permissions\`. | ${ToolGroup.Roles}, ${ToolGroup.Users} |
| Strafpunkte | \`/app/penalty-points\` | Penalty points for citizens. An entry can have an expiry date (Verfällt am); only active entries count. | ${ToolGroup.PenaltyPoints} |
| Flotte | \`/app/fleet\` | Own ships and the fleet of the organization. See [references/fleet.md](references/fleet.md). | ${ToolGroup.Fleet} |
| Wiki | \`/app/wiki\` | The knowledge of the organization. See [references/wiki.md](references/wiki.md). | ${ToolGroup.Wiki} |
| Events | \`/app/events\` | Operations and meetings with sign-up, lineup and briefing. See [references/events.md](references/events.md). | ${ToolGroup.Events}, ${ToolGroup.Lineup} |
| Tasks | \`/app/tasks\` | Quest system with rewards. See [references/tasks.md](references/tasks.md). | ${ToolGroup.Tasks} |
| SILC | \`/app/silc\` | Balances, transactions and salaries of the internal currency. See [references/silc-and-sincome.md](references/silc-and-sincome.md). | – |
| SINcome | \`/app/sincome\` | Pays out the profit of the organization for SILC. See [references/silc-and-sincome.md](references/silc-and-sincome.md). | – |
| Karriere | \`/app/career\` | Career trees: the way through the roles. | – |
| Dokumente | \`/app/documents\` | Study documents for the certificates of the organization. | – |
| Benachrichtigungen | \`/app/manual-notifications\` | Notifications with an own title and text to citizens or roles. | ${ToolGroup.ManualNotifications} |
| Changelog | \`/app/changelog\` | The changes of SAM | ${ToolGroup.Changelog} |
| System Log | \`/app/system-log\` | The audit log of all actions. It may show personal or sensitive data. | ${ToolGroup.SystemLog} |
| Statistiken | \`/app/statistics\` | Daily statistics of the organization and of the use of SAM, for example the fleet, the roles and the logins | ${ToolGroup.Statistics} |
| Log Analyzer | \`/app/tools/log-analyzer\` | Finds events in the Game.log of Star Citizen. A runtime of the Remote Control Program reads the log, and the owner shares the entries in the sharing popover of the top bar (grants). The owner sees all own entries. Other users see the entries of an owner only with a grant of the owner: a live grant gives the last 8 hours, a history grant the older entries. Needs \`logAnalyzer;read\` and \`remoteControlProgram;use\`. | – |
| aUEC Wallet | \`/app/auec-wallet\` | The history of the aUEC balance of a citizen in Star Citizen: a graph with time ranges and zoom, the revenue, the expenses and the profit against the previous range, each game environment (for example LIVE or PTU) separately, the LIVE patches as marks, and the log entries about aUEC. The desktop companion of the Remote Control Program supplies the balance. The owner sees all own data. Other users need grants of the owner, like in the Log Analyzer: on "Kontostand" for the balance, and on "Game Logs" for the log entries. Needs \`remoteControlProgram;use\`. | – |
| Game Telemetry Inspector | \`/app/game-telemetry-inspector\` | All data that Star Citizen sends to SAM through the Game Telemetry, live and field by field with its JSON path: the player and ship status, the location, the game session and the aUEC balance. The history of each field in a popover: a graph for a number, else a list of the changes. The own newest raw frame with all its fields. All game actions with a button each and their results, and the last action requests. The desktop companion of the Remote Control Program supplies the data and applies the actions. The owner sees all own data and requests all own actions. Other users see the data of an owner only with a live grant of the owner (the history before the last 8 hours only with a history grant), and request only the actions that a grant for actions ("Aktionsfreigabe") of the owner names. Needs \`remoteControlProgram;use\`. | – |
| Game MFD | \`/app/game-mfd\` | Own dashboards with the live data and the controls of Star Citizen, for a second screen. See [references/game-mfd.md](references/game-mfd.md). | ${ToolGroup.GameMfd} |
| Account | \`/app/account\` | Profile (time zone, birthday), notification settings, seasonal themes and sessions | – |
| KI-Agenten | \`/app/ai-agents\` | Connect AI clients via MCP, and download the Claude plugin and the skills of this server | – |
| Uploads | \`/app/uploads\` | The own file uploads, and all uploads with \`upload;manage\` | – |
| Timezones, Avatar Creator, Dogfight Trainer, Cornerstone Image Browser | see \`/app/apps\` | Small tools and a game | – |
| External apps | \`/app/external/<slug>\` | Apps that other teams develop and operate outside of SAM, for example for material requests. SAM shows them in a frame. Managers (\`externalApp;manage\`) change them on \`/app/apps/external\`, and the team of an app changes its description and its screenshot there. | ${ToolGroup.ExternalApps} |
`,
  files: [
    spynetReference,
    fleetReference,
    wikiReference,
    eventsReference,
    tasksReference,
    silcAndSincomeReference,
    gameMfdReference,
  ],
};
