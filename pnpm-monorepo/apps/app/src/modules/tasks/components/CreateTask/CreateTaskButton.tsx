"use client";

import { CreateFormId } from "@/modules/apps/utils/types";
import { Button2 } from "@/modules/common/components/Button2";
import { useOpenCreateForm } from "@/modules/common/components/CreateContext";
import clsx from "clsx";
import { FaPlus } from "react-icons/fa";

interface Props {
  readonly className?: string;
}

export const CreateTaskButton = ({ className }: Props) => {
  const openCreateForm = useOpenCreateForm(CreateFormId.Task);
  if (!openCreateForm) return null;

  return (
    <Button2
      onClick={openCreateForm}
      className={clsx(className)}
      title="Neuer Task"
    >
      <FaPlus />
      <span className="hidden sm:inline">Neuer Task</span>
    </Button2>
  );
};
