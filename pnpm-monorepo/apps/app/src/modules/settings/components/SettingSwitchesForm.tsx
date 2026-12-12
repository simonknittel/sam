"use client";

import { ActionErrorNote } from "@/modules/actions/components/ActionErrorNote";
import { useAction } from "@/modules/actions/utils/useAction";
import { debounce } from "lodash";
import {
  startTransition,
  useEffect,
  type FormEvent,
  type ReactNode,
} from "react";
import { saveSettingSwitches } from "../actions/saveSettingSwitches";

/** Milliseconds */
const SAVE_DEBOUNCE_DURATION = 1000;

interface Props {
  readonly className?: string;
  /** The switches of the form, see `SettingSwitch` */
  readonly children: ReactNode;
}

/**
 * Saves the switches when the changes pause for `SAVE_DEBOUNCE_DURATION`,
 * thus switches that the user toggles one after the other share one save
 */
export const SettingSwitchesForm = ({ className, children }: Props) => {
  const { state, formAction } = useAction(saveSettingSwitches, {
    errorToast: false,
  });

  const submit = debounce((form: HTMLFormElement) => {
    const formData = new FormData(form);

    startTransition(() => formAction(formData));
  }, SAVE_DEBOUNCE_DURATION);

  /**
   * A change that waits for the debounce is saved when the form unmounts (for
   * example on a navigation), and not lost.
   */
  useEffect(() => {
    return () => {
      submit.flush();
    };
  }, [submit]);

  const handleChange = (event: FormEvent<HTMLFormElement>) => {
    submit(event.currentTarget);
  };

  return (
    <form onChange={handleChange} className={className}>
      {children}

      <ActionErrorNote className="mt-4" state={state} />
    </form>
  );
};
