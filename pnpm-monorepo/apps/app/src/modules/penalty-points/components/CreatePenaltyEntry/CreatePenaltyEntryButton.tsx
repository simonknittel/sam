"use client";

import { CreateFormId } from "@/modules/apps/utils/types";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { useOpenCreateForm } from "@/modules/common/components/CreateContext";
import clsx from "clsx";
import { FaPlus } from "react-icons/fa";

interface Props {
  readonly className?: string;
}

export const CreatePenaltyEntryButton = ({ className }: Props) => {
  const openCreateForm = useOpenCreateForm(CreateFormId.PenaltyEntry);
  if (!openCreateForm) return null;

  return (
    <Button2
      onClick={openCreateForm}
      variant={Button2Variant.Secondary}
      className={clsx(className)}
      title="Neue Strafpunkte"
    >
      <FaPlus />
      <span className="hidden md:inline">Neue Strafpunkte</span>
    </Button2>
  );
};
