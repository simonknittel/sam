"use client";

import type { ActionResponse } from "@/modules/actions/utils/createAction";
import { CitizenInput } from "@/modules/citizen/components/CitizenInput";
import { type ReactNode } from "react";
import { FaExchangeAlt } from "react-icons/fa";
import { Button2, Button2Variant } from "./Button2";
import { DialogForm } from "./DialogForm";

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
 * The transfer of the owner of an event template, an event or a task. A
 * dialog form rather than a confirm dialog: the citizen picker opens its
 * option list in a portal, which an alert dialog's overlay would swallow the
 * clicks of.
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
}: Props) => (
  <DialogForm
    trigger={
      <Button2
        type="button"
        variant={buttonVariant}
        className={className}
        tooltip={showsButtonLabel ? undefined : buttonLabel}
      >
        <FaExchangeAlt />
        {showsButtonLabel && buttonLabel}
      </Button2>
    }
    heading={heading}
    action={action}
    hiddenFields={[{ name: "itemId", value: itemId }]}
    submitLabel="Übertragen"
    submitIcon={<FaExchangeAlt />}
  >
    <div className="mb-4 text-sm text-neutral-400">{description}</div>

    <CitizenInput
      name="newOwnerId"
      defaultValue={currentOwnerId ?? undefined}
    />
  </DialogForm>
);
