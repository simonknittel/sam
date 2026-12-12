"use client";

import { CreateFormId } from "@/modules/apps/utils/types";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { useOpenCreateForm } from "@/modules/common/components/CreateContext";
import { OnboardingTargetId } from "@/modules/onboarding/utils/targets";
import { FaPlus } from "react-icons/fa";

interface Props {
  readonly className?: string;
}

export const CreateShipButton = ({ className }: Props) => {
  const openCreateForm = useOpenCreateForm(CreateFormId.Ship);
  if (!openCreateForm) return null;

  return (
    <Button2
      onClick={openCreateForm}
      variant={Button2Variant.Secondary}
      className={className}
      title="Hinzufügen"
      data-onboarding-target={OnboardingTargetId.FleetAddShip}
    >
      <FaPlus />
      <span className="hidden md:inline">Hinzufügen</span>
    </Button2>
  );
};
