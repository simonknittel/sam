import type { SkillFile } from "../../skillDefinition.js";
import { ToolGroup } from "../../toolGroup.js";
import { formatToolNames } from "../formatToolNames.js";

export const tasksReference: SkillFile = {
  path: "references/tasks.md",
  description:
    "Tasks, the quest system of the organization: target groups, rewards, states, the owner and the managers, and who completes a task.",
  content: `# Tasks

Tasks (\`/app/tasks\`) are the quest system of the organization. A member posts a task with a reward, citizens do it, and the owner or a manager of the task confirms who did it.

- **Target group (Zielgruppe)**:
  - Public (Öffentlich): each citizen can accept the task (Annehmen) and drop it again (Aufgeben). When the task has required roles, only the citizens with one of them can. A limit of participants is optional.
  - Group (Gruppe): one task for the selected citizens.
  - Personalized (Personalisiert): a separate task for each selected citizen.
  - Group and personalized tasks need \`task;create;taskVisibility=PERSONALIZED\`, public tasks need \`task;create\`.
- **Owner and managers (Besitzer, Manager)**: the creator is the owner at first. Managers are citizens or roles: all members of a manager role manage the task. The owner, the managers and \`task;manage\` can change and cancel the task and confirm or undo completions. To delete the task, they also need \`task;delete\`. The transfer of the owner (Übertragen) is only in the web app; for who can transfer, see "Owners, managers and shares" in the skill \`sam-permissions\`. The owner and the managers get a notification when a citizen accepts or completes the task. The filter "Verwaltet von: Mir" lists the tasks that the user owns or manages.
- **Reward (Belohnung)**: new SILC ("Neue SILC", needs its own permission) or a text. Each citizen who completed the task gets the SILC.
- **States**: open (Offen), then completed (Erfüllt), cancelled (Abgebrochen) or expired (Abgelaufen, after the expiry date). Only an open task can change. The undo of a completion is the exception: it opens a completed task again.
- **Completion (Erfüllung)**: the owner or a manager (or \`task;manage\`) confirms a completion and selects who did it (Erfüllung bestätigen). A group or personalized task can let its citizens complete it themselves. The task detail lists all completions (Erfüllungen).
- **Repeatable (Erfüllungen)**: the total of the completions of a task. The task stays open until it has this number of completions, and the last one completes it. Until then, the credited citizens of a public task lose their assignment and accept the task again for one more completion. A lower total that is equal to the number of completions completes the task.
- **Undo**: the owner or a manager (or \`task;manage\`) can undo a wrong completion (Erfüllung zurücknehmen). For a task with new SILC, the actor also needs the permission to create new SILC, like for a change of the reward or the total. The new SILC of the completion is taken back, and a completed task is open again. A cancelled task stays cancelled.

Tools: ${formatToolNames(ToolGroup.Tasks)}.
`,
};
