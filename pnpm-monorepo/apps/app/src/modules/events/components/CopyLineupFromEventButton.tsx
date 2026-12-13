import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { DialogForm } from "@/modules/common/components/DialogForm";
import clsx from "clsx";
import { FaCopy } from "react-icons/fa";
import { copyLineupFromEvent } from "../actions/copyLineupFromEvent";
import { EventSelectionInput } from "./EventSelectionInput";

interface Props {
  readonly className?: string;
  readonly targetEventId: string;
}

export const CopyLineupFromEventButton = ({
  className,
  targetEventId,
}: Props) => (
  <DialogForm
    trigger={
      <Button2
        type="button"
        title="Aufstellung aus einem anderen Event kopieren"
        variant={Button2Variant.Secondary}
        className={clsx(className)}
      >
        <FaCopy />
      </Button2>
    }
    heading="Aufstellung aus einem anderen Event kopieren"
    action={copyLineupFromEvent}
    hiddenFields={[{ name: "targetEventId", value: targetEventId }]}
    submitLabel="Kopieren"
    submitIcon={<FaCopy />}
  >
    <EventSelectionInput name="sourceEventId" autoFocus />
  </DialogForm>
);
