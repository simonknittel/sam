"use client";

import { CreateFormId } from "@/modules/apps/utils/types";
import { Button2 } from "@/modules/common/components/Button2";
import { useOpenCreateForm } from "@/modules/common/components/CreateContext";
import clsx from "clsx";
import { FaPlus } from "react-icons/fa";

interface Props {
  readonly className?: string;
}

export const CreateEventButton = ({ className }: Props) => {
  const openCreateForm = useOpenCreateForm(CreateFormId.Event);
  if (!openCreateForm) return null;

  return (
    <Button2
      onClick={openCreateForm}
      className={clsx(className)}
      title="Event erstellen"
    >
      <FaPlus />
      <span className="hidden sm:inline">Event erstellen</span>
    </Button2>
  );
};
