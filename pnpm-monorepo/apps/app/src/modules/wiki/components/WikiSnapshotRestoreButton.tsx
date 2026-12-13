"use client";

import Button from "@/modules/common/components/Button";
import { DialogForm } from "@/modules/common/components/DialogForm";
import clsx from "clsx";
import { FaHistory } from "react-icons/fa";
import { restoreWikiPageSnapshot } from "../actions/restoreWikiPageSnapshot";

interface Props {
  readonly className?: string;
  readonly snapshotId: string;
  readonly name: string;
}

export const WikiSnapshotRestoreButton = ({
  className,
  snapshotId,
  name,
}: Props) => (
  /**
   * inline-flex, not a bare inline span: the button inside is a flex box,
   * which would otherwise split the span into anonymous block boxes whose
   * border box covers the button.
   */
  <span className={clsx("inline-flex", className)}>
    <DialogForm
      trigger={
        <Button
          type="button"
          variant="tertiary"
          title="Snapshot wiederherstellen"
        >
          <FaHistory /> Wiederherstellen
        </Button>
      }
      heading="Snapshot wiederherstellen"
      action={restoreWikiPageSnapshot}
      hiddenFields={[{ name: "snapshotId", value: snapshotId }]}
      submitLabel="Wiederherstellen"
      submitIcon={<FaHistory />}
    >
      <p>
        Soll der Snapshot &quot;{name}&quot; als aktueller Inhalt der Seite
        wiederhergestellt werden?
      </p>

      <p className="mt-2 text-sm text-neutral-400">
        Der aktuelle Stand wird vorher automatisch als Snapshot gesichert.
      </p>
    </DialogForm>
  </span>
);
