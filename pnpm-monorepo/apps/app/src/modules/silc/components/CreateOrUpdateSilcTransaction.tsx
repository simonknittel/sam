"use client";

import { CitizenInput } from "@/modules/citizen/components/CitizenInput";
import Button from "@/modules/common/components/Button";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { DialogForm } from "@/modules/common/components/DialogForm";
import { NumberInput } from "@/modules/common/components/form/NumberInput";
import { Textarea } from "@/modules/common/components/form/Textarea";
import type { Citizen, SilcTransaction } from "@sam-monorepo/database/browser";
import { SILC_DESCRIPTION_MAXIMUM_LENGTH } from "@sam-monorepo/domain";
import clsx from "clsx";
import { FaPen, FaPlus } from "react-icons/fa";
import { createSilcTransaction } from "../actions/createSilcTransaction";
import { updateSilcTransaction } from "../actions/updateSilcTransaction";

interface BaseProps {
  className?: string;
}

interface CreateProps extends BaseProps {
  initialReceiverIds?: Citizen["id"][];
  initialDescription?: string;
}

interface UpdateProps extends BaseProps {
  transaction: Pick<
    SilcTransaction,
    "id" | "receiverId" | "value" | "description"
  >;
}

type Props = CreateProps | UpdateProps;

export const CreateOrUpdateSilcTransaction = (props: Props) => {
  const transaction = "transaction" in props ? props.transaction : null;

  return (
    <DialogForm
      trigger={
        transaction ? (
          <Button
            variant="tertiary"
            className={clsx("w-auto px-2", props.className)}
            title="Transaktion bearbeiten"
            iconOnly
          >
            <FaPen />
          </Button>
        ) : (
          <Button2
            variant={Button2Variant.Secondary}
            className={clsx(props.className)}
            title="Transaktion erstellen"
          >
            <span className="hidden md:inline">Transaktion erstellen</span>
            <FaPlus />
          </Button2>
        )
      }
      heading={transaction ? "Transaktion bearbeiten" : "Transaktion erstellen"}
      action={transaction ? updateSilcTransaction : createSilcTransaction}
      hiddenFields={[{ name: "transactionId", value: transaction?.id }]}
      secondarySubmit={
        transaction
          ? undefined
          : {
              label: "Speichern und weitere Transaktion erstellen",
              name: "createAnother",
              keepsDialogOpen: true,
            }
      }
    >
      {transaction ? (
        <CitizenInput
          name="receiverId"
          defaultValue={transaction.receiverId}
          disabled
          autoFocus
        />
      ) : (
        <CitizenInput
          name="receiverId"
          multiple
          autoFocus
          defaultValue={
            "initialReceiverIds" in props ? props.initialReceiverIds : []
          }
        />
      )}

      <NumberInput
        name="value"
        label="Wert"
        hint="Kann negativ sein, um Guthaben zu entziehen."
        required
        defaultValue={transaction?.value || 1}
        labelClassName="mt-4"
      />

      <Textarea
        name="description"
        label="Beschreibung"
        hint="optional"
        maxLength={SILC_DESCRIPTION_MAXIMUM_LENGTH}
        defaultValue={
          transaction
            ? (transaction.description ?? "")
            : "initialDescription" in props
              ? props.initialDescription
              : ""
        }
        className="mt-4"
      />
    </DialogForm>
  );
};
