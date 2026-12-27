"use client";

import { ActionErrorNote } from "@/modules/actions/components/ActionErrorNote";
import type { ActionResponse } from "@/modules/actions/utils/createAction";
import { useAction } from "@/modules/actions/utils/useAction";
import {
  AlertDialog,
  useSubmitConfirmation,
} from "@/modules/common/components/AlertDialog";
import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import { Button2 } from "@/modules/common/components/Button2";
import type { FormEvent, ReactNode } from "react";
import { FaSave } from "react-icons/fa";

interface Confirmation {
  readonly title: string;
  readonly description: string;
  readonly confirmLabel: string;
}

interface Props {
  readonly externalAppId: string;
  readonly action: (formData: FormData) => Promise<ActionResponse>;
  readonly submitLabel?: string;
  readonly isSubmitDisabled?: boolean;
  /** Asks before the submission */
  readonly confirmation?: Confirmation | null;
  readonly children: ReactNode;
}

/** The form of one tile. It keeps its values after an error. */
export const ExternalAppForm = ({
  externalAppId,
  action,
  submitLabel = "Speichern",
  isSubmitDisabled = false,
  confirmation = null,
  children,
}: Props) => {
  const { state, isPending, submitWithoutReset } = useAction(action, {
    errorToast: false,
  });
  const submitConfirmation = useSubmitConfirmation(confirmation !== null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    submitConfirmation.onSubmit(event);
    if (event.defaultPrevented) return;

    submitConfirmation.close();
    submitWithoutReset(event);
  };

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <input type="hidden" name="externalAppId" value={externalAppId} />

      {children}

      <ActionErrorNote state={state} />

      {confirmation && (
        <AlertDialog
          isOpen={submitConfirmation.isOpen}
          onClose={submitConfirmation.close}
          title={confirmation.title}
          description={confirmation.description}
          confirmLabel={confirmation.confirmLabel}
        />
      )}

      <Button2
        type="submit"
        disabled={isPending || isSubmitDisabled}
        className="ml-auto"
      >
        {isPending ? <AsciiSpinner /> : <FaSave />}
        {submitLabel}
      </Button2>
    </form>
  );
};
