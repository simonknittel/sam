"use client";

import { Button2 } from "@/modules/common/components/Button2";
import {
  DialogForm,
  type DialogFormRenderForm,
} from "@/modules/common/components/DialogForm";
import Note from "@/modules/common/components/Note";
import { TextInput } from "@/modules/common/components/form/TextInput";
import { WikiPageSelect } from "@/modules/wiki/components/WikiPageSelect";
import { chooseWikiParentId } from "@/modules/wiki/utils/chooseWikiParentId";
import type { WikiPageTargetOption } from "@/modules/wiki/utils/getWikiPageTargets";
import { api } from "@/trpc/react";
import type { Variant } from "@sam-monorepo/database/browser";
import { WIKI_PAGE_TITLE_MAXIMUM_LENGTH } from "@sam-monorepo/domain";
import { useId, useState } from "react";
import { FaPlus } from "react-icons/fa";
import { createVariantWikiPage } from "../actions/createVariantWikiPage";

interface Props {
  readonly variant: Pick<Variant, "id" | "name">;
  readonly allowTopLevel: boolean;
}

export const CreateVariantWikiPageButton = ({
  variant,
  allowTopLevel,
}: Props) => (
  <DialogForm
    trigger={
      <Button2 type="button">
        <FaPlus />
        Neue Seite
      </Button2>
    }
    heading="Neue Wiki-Seite"
    action={createVariantWikiPage}
    hiddenFields={[{ name: "variantId", value: variant.id }]}
    submitLabel="Erstellen"
  >
    {(renderForm) => (
      <CreateVariantWikiPageContent
        variant={variant}
        allowTopLevel={allowTopLevel}
        renderForm={renderForm}
      />
    )}
  </DialogForm>
);

interface ContentProps {
  readonly variant: Pick<Variant, "id" | "name">;
  readonly allowTopLevel: boolean;
  readonly renderForm: DialogFormRenderForm;
}

const CreateVariantWikiPageContent = ({
  variant,
  allowTopLevel,
  renderForm,
}: ContentProps) => {
  /** Not cached: the parents must include the pages that were created since */
  const targets = api.wiki.getPageTargets.useQuery(
    { permission: "manage" },
    { gcTime: 0 },
  );

  if (targets.isError)
    return (
      <Note
        type="error"
        message="Die Seiten konnten nicht geladen werden. Bitte versuche es erneut."
      />
    );

  if (!targets.data)
    return (
      <div className="h-40 animate-pulse rounded-secondary bg-neutral-900" />
    );

  if (!allowTopLevel && targets.data.length === 0)
    return (
      <Note
        type="info"
        message="Neue Seiten kannst du nur in Seiten anlegen, die du verwaltest. Derzeit verwaltest du keine Seite."
      />
    );

  return renderForm(
    <CreateVariantWikiPageFields
      variant={variant}
      targets={targets.data}
      allowTopLevel={allowTopLevel}
    />,
  );
};

interface FieldsProps {
  readonly variant: Pick<Variant, "id" | "name">;
  readonly targets: WikiPageTargetOption[];
  readonly allowTopLevel: boolean;
}

const CreateVariantWikiPageFields = ({
  variant,
  targets,
  allowTopLevel,
}: FieldsProps) => {
  const parentSelectId = useId();
  const [parentId, setParentId] = useState(() =>
    chooseWikiParentId(targets, allowTopLevel),
  );

  return (
    <>
      <TextInput
        name="title"
        label="Titel"
        maxLength={WIKI_PAGE_TITLE_MAXIMUM_LENGTH}
        defaultValue={variant.name}
        required
        autoFocus
      />

      <label className="mt-4 mb-1 block" htmlFor={parentSelectId}>
        Übergeordnete Seite
      </label>
      <WikiPageSelect
        id={parentSelectId}
        name="parentId"
        value={parentId}
        onChange={(event) => setParentId(event.target.value)}
        required={!allowTopLevel}
        targets={targets}
        emptyOptionLabel={allowTopLevel ? "Oberste Ebene" : undefined}
      />

      {parentId === "" && (
        <p className="mt-2 text-sm text-neutral-400">
          Neue Seiten auf oberster Ebene sind zunächst privat: Nur du kannst sie
          sehen und bearbeiten. Die Berechtigungen kannst du anschließend an der
          Seite anpassen.
        </p>
      )}
    </>
  );
};
