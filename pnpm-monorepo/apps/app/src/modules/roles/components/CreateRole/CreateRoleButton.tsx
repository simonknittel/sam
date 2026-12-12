"use client";

import { CreateFormId } from "@/modules/apps/utils/types";
import { Button2 } from "@/modules/common/components/Button2";
import { useOpenCreateForm } from "@/modules/common/components/CreateContext";
import clsx from "clsx";
import { FaPlus } from "react-icons/fa";

interface Props {
  readonly className?: string;
}

export const CreateRoleButton = ({ className }: Props) => {
  const openCreateForm = useOpenCreateForm(CreateFormId.Role);
  if (!openCreateForm) return null;

  return (
    <Button2 onClick={openCreateForm} className={clsx(className)}>
      <FaPlus />
      Neue Rolle
    </Button2>
  );
};
