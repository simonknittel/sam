"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { DialogForm } from "@/modules/common/components/DialogForm";
import { TextInput } from "@/modules/common/components/form/TextInput";
import { FaPlus } from "react-icons/fa";
import { createManufacturer } from "../actions/createManufacturer";

export const CreateManufacturereButton = () => (
  <DialogForm
    trigger={
      <Button2 variant={Button2Variant.Secondary}>
        Neu <FaPlus />
      </Button2>
    }
    heading="Hersteller anlegen"
    action={createManufacturer}
  >
    <TextInput name="name" label="Name" required autoFocus />
  </DialogForm>
);
