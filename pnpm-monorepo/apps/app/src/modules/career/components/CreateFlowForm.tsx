"use client";

import { ActionErrorNote } from "@/modules/actions/components/ActionErrorNote";
import { useAction } from "@/modules/actions/utils/useAction";
import { SubmitButton } from "@/modules/common/components/SubmitButton";
import { FaSave } from "react-icons/fa";
import { createFlow } from "../actions/createFlow";
import { FlowNameAndSlugFields } from "./FlowNameAndSlugFields";

interface Props {
  readonly className?: string;
  readonly onSuccess?: () => void;
}

export const CreateFlowForm = ({ className, onSuccess }: Props) => {
  const { state, formAction } = useAction(createFlow, {
    errorToast: false,
    onSuccess: onSuccess ? () => onSuccess() : undefined,
  });

  return (
    <form action={formAction} className={className}>
      <FlowNameAndSlugFields />

      <ActionErrorNote className="mt-4" state={state} />

      <div className="mt-8 flex justify-end">
        <SubmitButton icon={<FaSave />}>Speichern</SubmitButton>
      </div>
    </form>
  );
};
