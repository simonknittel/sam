"use client";

import { Button2 } from "@/modules/common/components/Button2";
import {
  DialogForm,
  DialogFormErrorDisplay,
} from "@/modules/common/components/DialogForm";
import { FaPlus } from "react-icons/fa";
import { createRoleTag } from "../../actions/createRoleTag";
import { RoleTagFields } from "./RoleTagFields";

export const CreateRoleTagButton = () => (
  <DialogForm
    trigger={
      <Button2>
        <FaPlus />
        Neuer Tag
      </Button2>
    }
    heading="Neuer Tag"
    action={createRoleTag}
    errorDisplay={DialogFormErrorDisplay.Inline}
  >
    <RoleTagFields autoFocus />
  </DialogForm>
);
