"use client";

import { useAction } from "@/modules/actions/utils/useAction";
import { Button2Variant } from "@/modules/common/components/Button2";
import { SubmitButton } from "@/modules/common/components/SubmitButton";
import { FaCheckDouble } from "react-icons/fa";
import { markAllChangelogEntriesAsRead } from "../actions/markAllChangelogEntriesAsRead";

interface Props {
  readonly className?: string;
}

export const MarkAllAsReadForm = ({ className }: Props) => {
  const { formAction } = useAction(markAllChangelogEntriesAsRead);

  return (
    <form action={formAction} className={className}>
      <SubmitButton variant={Button2Variant.Secondary} icon={<FaCheckDouble />}>
        Alle als gelesen markieren
      </SubmitButton>
    </form>
  );
};
