"use client";

import { Button2 } from "@/modules/common/components/Button2";
import { useCreateContext } from "@/modules/common/components/CreateContext";
import { FaPlus } from "react-icons/fa";
import { toCreateItem } from "../hooks/useCreateItems";
import type { CreateFormId } from "../utils/types";
import { CreateMenu } from "./CreateMenu";

interface Props {
  readonly formIds: readonly CreateFormId[];
}

/**
 * The button "Neu" of an app, with the forms that the viewer may use. Only one
 * form opens without the menu.
 */
export const AppCreateMenu = ({ formIds }: Props) => {
  const { forms, openCreateModal } = useCreateContext();
  const appForms = forms.filter((form) => formIds.includes(form.id));

  const [firstForm, ...otherForms] = appForms;
  if (!firstForm) return null;

  /** Also distinguishes the button from the button "Neu" of the shell */
  const title = `Neu: ${new Intl.ListFormat("de", { type: "disjunction" }).format(appForms.map((form) => form.label))}`;
  /** Without tabs, the header has no other element that moves it to the right */
  const className = "ml-auto";

  if (otherForms.length === 0)
    return (
      <Button2
        type="button"
        onClick={() => openCreateModal(firstForm.id)}
        className={className}
        title={title}
        aria-label={title}
      >
        <FaPlus />
        Neu
      </Button2>
    );

  return (
    <CreateMenu
      items={appForms.map(toCreateItem)}
      triggerRender={<Button2 />}
      triggerClassName={className}
      triggerTitle={title}
      side="bottom"
    />
  );
};
