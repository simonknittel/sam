"use client";

import { Button2 } from "@/modules/common/components/Button2";
import {
  DialogForm,
  DialogFormErrorDisplay,
} from "@/modules/common/components/DialogForm";
import { TextInput } from "@/modules/common/components/form/TextInput";
import { EXTERNAL_APP_NAME_MAXIMUM_LENGTH } from "@sam-monorepo/domain";
import { FaPlus } from "react-icons/fa";
import { createExternalApp } from "../actions/createExternalApp";

export const CreateExternalAppButton = () => (
  <DialogForm
    trigger={
      <Button2>
        <FaPlus />
        Neue App
      </Button2>
    }
    heading="Neue externe App"
    action={createExternalApp}
    errorDisplay={DialogFormErrorDisplay.Inline}
  >
    <TextInput
      label="Name"
      name="name"
      required
      maxLength={EXTERNAL_APP_NAME_MAXIMUM_LENGTH}
      hint="Die App ist zuerst ein Entwurf. Alles Weitere kannst du danach einstellen."
      autoFocus
    />
  </DialogForm>
);
