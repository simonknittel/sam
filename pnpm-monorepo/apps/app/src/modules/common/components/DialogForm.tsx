"use client";

import { ActionErrorNote } from "@/modules/actions/components/ActionErrorNote";
import type { ActionResponse } from "@/modules/actions/utils/createAction";
import { useAction } from "@/modules/actions/utils/useAction";
import { useRef, useState, type ReactElement, type ReactNode } from "react";
import { FaSave } from "react-icons/fa";
import { AsciiSpinner } from "./AsciiSpinner";
import { Button2, Button2Variant } from "./Button2";
import { HiddenFields, type HiddenField } from "./form/HiddenFields";
import Modal, { ModalFooter } from "./Modal";

export enum DialogFormWidth {
  Medium = "medium",
  Wide = "wide",
}

const WIDTH_CLASS_NAMES: Record<DialogFormWidth, string> = {
  [DialogFormWidth.Medium]: "w-120",
  [DialogFormWidth.Wide]: "w-160",
};

export enum DialogFormErrorDisplay {
  /**
   * Also for a dialog that the refresh after a conflict can remove, for
   * example when a different user deleted the target
   */
  Toast = "toast",
  /** In the dialog, above the buttons */
  Inline = "inline",
}

interface SubmitOptions {
  readonly submitLabel?: string;
  readonly submitIcon?: ReactNode;
  readonly submitDisabled?: boolean;
}

interface SecondarySubmit {
  readonly label: string;
  /** The form data of a submit with this button has this field */
  readonly name: string;
  readonly value?: string;
  /**
   * After a success, the dialog stays open, the form starts again and the
   * focus goes to the first field. For example for "Speichern und weitere …
   * erstellen".
   */
  readonly keepsDialogOpen?: boolean;
}

export type DialogFormRenderForm = (
  fields: ReactNode,
  options?: SubmitOptions,
) => ReactNode;

interface FormProps extends SubmitOptions {
  readonly action: (formData: FormData) => Promise<ActionResponse>;
  readonly hiddenFields?: readonly HiddenField[];
  readonly secondarySubmit?: SecondarySubmit;
  readonly errorDisplay?: DialogFormErrorDisplay;
  readonly onSuccess?: (formData: FormData) => void;
}

interface Props extends FormProps {
  /**
   * The button that opens the dialog. The dialog gives the focus back to it
   * when it closes.
   */
  readonly trigger: ReactElement;
  /** Also the accessible name of the dialog */
  readonly heading: string;
  readonly width?: DialogFormWidth;
  /**
   * The fields. A function is for content that must load (or decide) before
   * the form shows: it calls `renderForm` with the fields, or shows different
   * content, for example a note when the form cannot work.
   */
  readonly children:
    ReactNode | ((renderForm: DialogFormRenderForm) => ReactNode);
}

/**
 * The dialog renders its content only while it is open. Thus each open starts
 * with the default values of the fields and without the error of the last
 * open.
 */
export const DialogForm = ({
  trigger,
  heading,
  width = DialogFormWidth.Medium,
  children,
  ...formProps
}: Props) => {
  const [isOpen, setIsOpen] = useState(false);
  const close = () => setIsOpen(false);

  const renderForm: DialogFormRenderForm = (fields, options) => (
    <DialogFormBody {...formProps} {...options} onClose={close}>
      {fields}
    </DialogFormBody>
  );

  return (
    <Modal
      isOpen={isOpen}
      onRequestClose={close}
      trigger={trigger}
      onRequestOpen={() => setIsOpen(true)}
      className={WIDTH_CLASS_NAMES[width]}
      heading={<h2>{heading}</h2>}
    >
      {typeof children === "function"
        ? children(renderForm)
        : renderForm(children)}
    </Modal>
  );
};

interface BodyProps extends FormProps {
  readonly children: ReactNode;
  readonly onClose: () => void;
}

const FIRST_FIELD_SELECTOR =
  "input:not([type='hidden']):not(:disabled), select:not(:disabled), textarea:not(:disabled)";

const DialogFormBody = ({
  action,
  hiddenFields,
  secondarySubmit,
  errorDisplay = DialogFormErrorDisplay.Toast,
  onSuccess,
  submitLabel = "Speichern",
  submitIcon,
  submitDisabled = false,
  children,
  onClose,
}: BodyProps) => {
  const formRef = useRef<HTMLFormElement>(null);

  /**
   * Without the reset of React after an action: after an error, the fields
   * keep the values of the user
   */
  const { state, isPending, submitWithoutReset } = useAction(action, {
    errorToast: errorDisplay === DialogFormErrorDisplay.Toast,
    onSuccess: (formData) => {
      onSuccess?.(formData);

      const form = formRef.current;
      if (
        form &&
        secondarySubmit?.keepsDialogOpen &&
        formData.has(secondarySubmit.name)
      ) {
        form.reset();
        form.querySelector<HTMLElement>(FIRST_FIELD_SELECTOR)?.focus();
        return;
      }

      onClose();
    },
  });

  const isDisabled = isPending || submitDisabled;
  const icon = isPending ? <AsciiSpinner /> : (submitIcon ?? <FaSave />);

  return (
    <form ref={formRef} onSubmit={submitWithoutReset}>
      {hiddenFields && <HiddenFields fields={hiddenFields} />}

      {children}

      {errorDisplay === DialogFormErrorDisplay.Inline && (
        <ActionErrorNote className="mt-4" state={state} />
      )}

      <ModalFooter>
        {/*
         * The main button comes first: it is the default button of the form,
         * thus Enter in a field submits with it. It shows at the right, and
         * in the last line when the buttons do not fit into one line.
         */}
        <div className="flex flex-row-reverse flex-wrap-reverse gap-2">
          <Button2 type="submit" disabled={isDisabled}>
            {icon}
            {submitLabel}
          </Button2>

          {secondarySubmit && (
            <Button2
              type="submit"
              variant={Button2Variant.Secondary}
              name={secondarySubmit.name}
              value={secondarySubmit.value}
              disabled={isDisabled}
            >
              {icon}
              {secondarySubmit.label}
            </Button2>
          )}
        </div>
      </ModalFooter>
    </form>
  );
};
