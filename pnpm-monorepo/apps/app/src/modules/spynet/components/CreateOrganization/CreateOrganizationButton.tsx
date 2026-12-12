"use client";

import { CreateFormId } from "@/modules/apps/utils/types";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { useOpenCreateForm } from "@/modules/common/components/CreateContext";
import { FaPlus } from "react-icons/fa";

export const CreateOrganizationButton = () => {
  const openCreateForm = useOpenCreateForm(CreateFormId.Organization);
  if (!openCreateForm) return null;

  return (
    <Button2
      variant={Button2Variant.Secondary}
      onClick={openCreateForm}
      title="Neue Organisation erstellen"
    >
      <FaPlus /> Organisation
    </Button2>
  );
};
