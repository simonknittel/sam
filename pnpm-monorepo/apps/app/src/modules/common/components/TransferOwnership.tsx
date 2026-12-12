"use client";

import type { ActionResponse } from "@/modules/actions/utils/createAction";
import { useAction } from "@/modules/actions/utils/useAction";
import { CitizenInput } from "@/modules/citizen/components/CitizenInput";
import { useState, type ReactNode } from "react";
import { FaExchangeAlt } from "react-icons/fa";
import { Button2, Button2Variant } from "./Button2";
import Modal from "./Modal";
import { SubmitButton } from "./SubmitButton";

interface Props {
  readonly className?: string;
  /** Gets the fields `itemId` and `newOwnerId` */
  readonly action: (formData: FormData) => Promise<ActionResponse>;
  readonly itemId: string;
  readonly currentOwnerId: string | null;
  readonly buttonLabel: string;
  readonly buttonVariant?: Button2Variant;
  /** Without the label, the button shows only its icon and names it in a tooltip */
  readonly showsButtonLabel?: boolean;
  readonly heading: string;
  /** What the new owner may do and what the current owner keeps */
  readonly description: ReactNode;
}

/**
 * The transfer of the owner of an event template, an event or a task. A plain
 * modal rather than a confirm dialog: the citizen picker opens its option list
 * in a portal, which an alert dialog's overlay would swallow the clicks of.
 */
export const TransferOwnership = ({
  className,
  action,
  itemId,
  currentOwnerId,
  buttonLabel,
  buttonVariant = Button2Variant.Primary,
  showsButtonLabel = true,
  heading,
  description,
}: Props) => {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <Button2
        type="button"
        variant={buttonVariant}
        className={className}
        onClick={() => setIsOpen(true)}
        tooltip={showsButtonLabel ? undefined : buttonLabel}
      >
        <FaExchangeAlt />
        {showsButtonLabel && buttonLabel}
      </Button2>

      {isOpen && (
        <Modal
          isOpen={true}
          onRequestClose={() => setIsOpen(false)}
          className="w-120"
          heading={<h2>{heading}</h2>}
        >
          <TransferForm
            action={action}
            itemId={itemId}
            currentOwnerId={currentOwnerId}
            description={description}
            onSuccess={() => setIsOpen(false)}
          />
        </Modal>
      )}
    </>
  );
};

interface FormProps extends Pick<
  Props,
  "action" | "itemId" | "currentOwnerId" | "description"
> {
  readonly onSuccess: () => void;
}

const TransferForm = ({
  action,
  itemId,
  currentOwnerId,
  description,
  onSuccess,
}: FormProps) => {
  const { formAction } = useAction(action, { onSuccess });

  return (
    <form action={formAction}>
      <input type="hidden" name="itemId" value={itemId} />

      <div className="mb-4 text-sm text-neutral-400">{description}</div>

      <CitizenInput
        name="newOwnerId"
        defaultValue={currentOwnerId ?? undefined}
      />

      <div className="mt-8 flex justify-end">
        <SubmitButton icon={<FaExchangeAlt />}>Übertragen</SubmitButton>
      </div>
    </form>
  );
};
