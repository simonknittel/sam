"use client";

import { runAction } from "@/modules/actions/utils/runAction";
import Button from "@/modules/common/components/Button";
import { DialogForm } from "@/modules/common/components/DialogForm";
import { useTransition } from "react";
import { FaTrash, FaTrashRestore } from "react-icons/fa";
import { destroyWikiPage } from "../actions/destroyWikiPage";
import { restoreWikiPage } from "../actions/restoreWikiPage";

interface Props {
  readonly className?: string;
  readonly pageId: string;
  readonly title: string;
}

export const WikiTrashActions = ({ className, pageId, title }: Props) => {
  const [isRestorePending, startRestoreTransition] = useTransition();

  const restore = () => {
    startRestoreTransition(async () => {
      const formData = new FormData();
      formData.set("id", pageId);
      await runAction(restoreWikiPage, formData);
    });
  };

  return (
    <span className={className}>
      <Button
        type="button"
        variant="tertiary"
        onClick={restore}
        disabled={isRestorePending}
        title="Seite wiederherstellen"
      >
        <FaTrashRestore /> Wiederherstellen
      </Button>

      <DialogForm
        trigger={
          <Button
            type="button"
            variant="tertiary"
            disabled={isRestorePending}
            title="Seite endgültig löschen"
          >
            <FaTrash /> Endgültig löschen
          </Button>
        }
        heading="Endgültig löschen"
        action={destroyWikiPage}
        hiddenFields={[{ name: "id", value: pageId }]}
        submitLabel="Endgültig löschen"
        submitIcon={<FaTrash />}
      >
        <p>
          Soll die Seite &quot;{title}&quot; inklusive aller Unterseiten
          endgültig gelöscht werden? Dies kann nicht rückgängig gemacht werden.
        </p>
      </DialogForm>
    </span>
  );
};
