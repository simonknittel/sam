import "server-only";

import { Button2Variant } from "@/modules/common/components/Button2";
import { CitizenLink } from "@/modules/common/components/CitizenLink";
import { AddManagersButton } from "@/modules/common/components/Managers/AddManagersButton";
import { ManagerList } from "@/modules/common/components/Managers/ManagerList";
import { Tile } from "@/modules/common/components/Tile";
import { TransferOwnership } from "@/modules/common/components/TransferOwnership";
import {
  toAccessManagerRows,
  type VisibleTask,
} from "@sam-monorepo/application";
import clsx from "clsx";
import { addTaskManagers } from "../actions/addTaskManagers";
import { removeTaskManager } from "../actions/removeTaskManager";
import { transferTaskOwnership } from "../actions/transferTaskOwnership";

interface Props {
  readonly className?: string;
  readonly task: Pick<VisibleTask, "id" | "ownerId" | "owner" | "accessGrants">;
  /** Only while the task is open */
  readonly canChangeManagers: boolean;
  /** Only while the task is open */
  readonly canTransferOwner: boolean;
}

/**
 * The owner and the managers of the task. The columns are those of the
 * organizer and the managers of an event.
 */
export const TaskManagement = ({
  className,
  task,
  canChangeManagers,
  canTransferOwner,
}: Props) => (
  <div
    className={clsx(
      "grid gap-x-4 gap-y-2 md:grid-cols-[16rem_minmax(0,1fr)]",
      className,
    )}
  >
    <Tile
      heading="Besitzer"
      cta={
        canTransferOwner ? (
          <TransferOwnership
            action={transferTaskOwnership}
            itemId={task.id}
            currentOwnerId={task.ownerId}
            buttonLabel="Übertragen"
            buttonVariant={Button2Variant.Secondary}
            heading="Besitz übertragen"
            description="Der ausgewählte Citizen wird Besitzer dieses Tasks. Die anderen Manager bleiben unverändert. Wenn du selbst kein Manager bist und die Berechtigung „Tasks verwalten“ fehlt, kannst du den Task danach nicht mehr verwalten."
          />
        ) : null
      }
    >
      {task.owner ? <CitizenLink citizen={task.owner} /> : "-"}
    </Tile>

    <Tile
      heading="Manager"
      cta={
        canChangeManagers ? (
          <AddManagersButton action={addTaskManagers} itemId={task.id} />
        ) : null
      }
    >
      <ManagerList
        itemId={task.id}
        {...toAccessManagerRows(task.accessGrants, task.ownerId)}
        removeAction={canChangeManagers ? removeTaskManager : undefined}
      />
    </Tile>
  </div>
);
