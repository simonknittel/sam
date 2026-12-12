"use client";

import { CreateFormId } from "@/modules/apps/utils/types";
import { Button2 } from "@/modules/common/components/Button2";
import { useOpenCreateForm } from "@/modules/common/components/CreateContext";
import clsx from "clsx";
import { FaPlus } from "react-icons/fa";

interface Props {
  readonly className?: string;
}

export const CreateProfitDistributionCycleButton = ({ className }: Props) => {
  const openCreateForm = useOpenCreateForm(
    CreateFormId.ProfitDistributionCycle,
  );
  if (!openCreateForm) return null;

  return (
    <Button2
      onClick={openCreateForm}
      className={clsx(className)}
      title="Neuer SINcome-Zeitraum"
    >
      <FaPlus />
      <span className="hidden sm:inline">Neuer SINcome-Zeitraum</span>
    </Button2>
  );
};
