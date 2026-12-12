"use client";

import { CreateFormId } from "@/modules/apps/utils/types";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { useOpenCreateForm } from "@/modules/common/components/CreateContext";
import { FaCalendarPlus } from "react-icons/fa";

interface Props {
  readonly templateId: string;
  readonly withLabel?: boolean;
}

export const UseEventTemplateButton = ({ templateId, withLabel }: Props) => {
  const open = useOpenCreateForm(CreateFormId.Event, { templateId });
  if (!open) return null;

  return withLabel ? (
    <Button2 type="button" onClick={open}>
      <FaCalendarPlus />
      Verwenden
    </Button2>
  ) : (
    <Button2
      type="button"
      variant={Button2Variant.IconOnly}
      tooltip="Verwenden"
      onClick={open}
    >
      <FaCalendarPlus />
    </Button2>
  );
};
