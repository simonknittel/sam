"use client";

import { CreateFormId } from "@/modules/apps/utils/types";
import { Button2 } from "@/modules/common/components/Button2";
import { useOpenCreateForm } from "@/modules/common/components/CreateContext";
import clsx from "clsx";
import { FaPlus } from "react-icons/fa";

interface Props {
  readonly className?: string;
}

export const CreateManualNotificationButton = ({ className }: Props) => {
  const openCreateForm = useOpenCreateForm(CreateFormId.ManualNotification);
  if (!openCreateForm) return null;

  return (
    <Button2
      onClick={openCreateForm}
      className={clsx(className)}
      title="Neue Benachrichtigung"
    >
      <FaPlus />
      <span className="hidden sm:inline">Neue Benachrichtigung</span>
    </Button2>
  );
};
