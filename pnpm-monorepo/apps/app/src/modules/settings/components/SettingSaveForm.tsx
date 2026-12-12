"use client";

import { ActionErrorNote } from "@/modules/actions/components/ActionErrorNote";
import { useAction } from "@/modules/actions/utils/useAction";
import { SubmitButton } from "@/modules/common/components/SubmitButton";
import clsx from "clsx";
import type { ReactNode } from "react";
import { FaSave } from "react-icons/fa";
import { saveSetting } from "../actions/saveSetting";
import { SettingInputName } from "../utils/settingFormData";

interface Props {
  readonly className?: string;
  readonly settingKey: string;
  /** The inputs of the value, see `parseSettingFormData()` */
  readonly children: ReactNode;
}

/** The form of one setting with its save button */
export const SettingSaveForm = ({ className, settingKey, children }: Props) => {
  const { state, formAction } = useAction(saveSetting, { errorToast: false });

  return (
    <form action={formAction} className={clsx(className)}>
      <input type="hidden" name={SettingInputName.Key} value={settingKey} />

      {children}

      <SubmitButton icon={<FaSave />} className="mt-4 ml-auto">
        Speichern
      </SubmitButton>

      <ActionErrorNote className="mt-4" state={state} />
    </form>
  );
};
