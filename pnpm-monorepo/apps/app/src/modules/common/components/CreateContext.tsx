"use client";

import {
  CreateFormWidth,
  type CreateFormEntry,
  type CreateFormId,
  type CreateFormPayload,
  type CreateLinkEntry,
} from "@/modules/apps/utils/types";
import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import Modal from "@/modules/common/components/Modal";
import clsx from "clsx";
import type { ReactNode } from "react";
import { createContext, Suspense, useContext, useState } from "react";

interface CreateContext {
  /** The forms that the viewer may use, see `createForms` of the manifest */
  readonly forms: readonly CreateFormEntry[];
  /** The create pages of the external apps */
  readonly links: readonly CreateLinkEntry[];
  readonly openCreateModal: (
    formId: CreateFormId,
    payload?: CreateFormPayload,
  ) => void;
}

const CreateContext = createContext<CreateContext | undefined>(undefined);

interface Props {
  readonly children: ReactNode;
  readonly forms: readonly CreateFormEntry[];
  readonly links: readonly CreateLinkEntry[];
}

export const CreateContextProvider = ({ children, forms, links }: Props) => {
  const [currentlyOpenForm, setCurrentlyOpenForm] = useState<{
    readonly form: CreateFormEntry;
    readonly payload?: CreateFormPayload;
  } | null>(null);

  /** A form that the viewer may not use is not in the list and stays closed */
  const openCreateModal = (
    formId: CreateFormId,
    payload?: CreateFormPayload,
  ) => {
    const form = forms.find((candidate) => candidate.id === formId);
    if (form) setCurrentlyOpenForm({ form, payload });
  };

  const value = {
    forms,
    links,
    openCreateModal,
  };

  return (
    <CreateContext value={value}>
      {children}

      {currentlyOpenForm && (
        <ModalWithFormComponent
          form={currentlyOpenForm.form}
          payload={currentlyOpenForm.payload}
          onRequestClose={() => setCurrentlyOpenForm(null)}
        />
      )}
    </CreateContext>
  );
};

interface ModalWithFormComponentProps {
  readonly form: CreateFormEntry;
  readonly payload?: CreateFormPayload;
  readonly onRequestClose: () => void;
}

const ModalWithFormComponent = ({
  form,
  payload,
  onRequestClose,
}: ModalWithFormComponentProps) => {
  return (
    <Modal
      isOpen={true}
      onRequestClose={onRequestClose}
      className={clsx({
        "w-120": form.width === CreateFormWidth.Narrow,
        "w-3xl": form.width === CreateFormWidth.Wide,
      })}
      heading={<h2>{form.heading}</h2>}
    >
      <Suspense
        fallback={
          <div className="flex items-center justify-center p-8">
            <AsciiSpinner className="text-5xl text-neutral-500" />
          </div>
        }
      >
        <form.form {...payload} onSuccess={onRequestClose} />
      </Suspense>
    </Modal>
  );
};

export function useCreateContext() {
  const context = useContext(CreateContext);
  if (!context) throw new Error("[CreateContext] Provider is missing!");
  return context;
}

/**
 * Opens the form, or null when the viewer may not use it: a create button
 * hides itself then
 */
export const useOpenCreateForm = (
  formId: CreateFormId,
  payload?: CreateFormPayload,
) => {
  const { forms, openCreateModal } = useCreateContext();

  return forms.some((form) => form.id === formId)
    ? () => openCreateModal(formId, payload)
    : null;
};
