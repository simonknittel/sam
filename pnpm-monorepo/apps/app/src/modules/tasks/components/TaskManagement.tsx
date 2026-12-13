import "server-only";

import { Button2Variant } from "@/modules/common/components/Button2";
import { CitizenLink } from "@/modules/common/components/CitizenLink";
import { AddManagersButton } from "@/modules/common/components/Managers/AddManagersButton";
import { ManagerList } from "@/modules/common/components/Managers/ManagerList";
import { Tile } from "@/modules/common/components/Tile";
import { TransferOwnership } from "@/modules/common/components/TransferOwnership";
import {
  getAccessOwner,
  toAccessManagerRows,
  type VisibleTask,
} from "@sam-monorepo/application";
import clsx from "clsx";
import { addTaskManagers } from "../actions/addTaskManagers";
import { removeTaskManager } from "../actions/removeTaskManager";
import { transferTaskOwnership } from "../actions/transferTaskOwnership";

interface Props {
  readonly className?: string;
  readonly task: Pick<VisibleTask, "id" | "accessGrants">;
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
}: Props) => {
  const owner = getAccessOwner(task.accessGrants);

  return (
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
              currentOwnerId={owner?.id ?? null}
              buttonLabel="Übertragen"
              buttonVariant={Button2Variant.Secondary}
              heading="Besitz übertragen"
              description="Der ausgewählte Citizen wird Besitzer dieses Tasks. Die anderen Manager bleiben unverändert."
            />
          ) : null
        }
      >
        {owner ? <CitizenLink citizen={owner} /> : "-"}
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
          {...toAccessManagerRows(task.accessGrants)}
          removeAction={canChangeManagers ? removeTaskManager : undefined}
        />
      </Tile>
    </div>
  );
};
