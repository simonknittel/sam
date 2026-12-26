"use client";

import { useCreateContext } from "@/modules/common/components/CreateContext";
import type { CreateFormEntry, CreateFormId } from "../utils/types";

export enum CreateItemType {
  Modal = "modal",
  Link = "link",
}

interface ModalCreateItem {
  readonly type: CreateItemType.Modal;
  readonly label: string;
  readonly formId: CreateFormId;
}

interface LinkCreateItem {
  readonly type: CreateItemType.Link;
  readonly label: string;
  readonly href: string;
}

export type CreateItem = ModalCreateItem | LinkCreateItem;

export const toCreateItem = (form: CreateFormEntry): ModalCreateItem => ({
  type: CreateItemType.Modal,
  label: form.label,
  formId: form.id,
});

/** The entries of the menu "Neu", from the manifest */
export const useCreateItems = (): CreateItem[] => {
  const { forms, links } = useCreateContext();

  return [
    ...links.map((link): LinkCreateItem => ({
      type: CreateItemType.Link,
      label: link.label,
      href: link.href,
    })),
    ...forms.map(toCreateItem),
  ].toSorted((first, second) => first.label.localeCompare(second.label));
};
