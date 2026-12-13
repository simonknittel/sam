"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import {
  DialogForm,
  type DialogFormRenderForm,
} from "@/modules/common/components/DialogForm";
import { WikiPageSelect } from "@/modules/wiki/components/WikiPageSelect";
import { api } from "@/trpc/react";
import { useId } from "react";
import { FaLink } from "react-icons/fa";
import { linkVariantWikiPage } from "../actions/linkVariantWikiPage";

interface Props {
  readonly variantId: string;
}

export const LinkVariantWikiPageButton = ({ variantId }: Props) => (
  <DialogForm
    trigger={
      <Button2 type="button" variant={Button2Variant.Secondary}>
        <FaLink />
        Seite verknüpfen
      </Button2>
    }
    heading="Wiki-Seite verknüpfen"
    action={linkVariantWikiPage}
    hiddenFields={[{ name: "variantId", value: variantId }]}
    submitLabel="Verknüpfen"
    submitIcon={<FaLink />}
  >
    {(renderForm) => <LinkVariantWikiPageFields renderForm={renderForm} />}
  </DialogForm>
);

interface FieldsProps {
  readonly renderForm: DialogFormRenderForm;
}

const LinkVariantWikiPageFields = ({ renderForm }: FieldsProps) => {
  const selectId = useId();
  const targets = api.wiki.getPageTargets.useQuery(
    { permission: "read" },
    { gcTime: 0 },
  );

  return renderForm(
    <>
      <label className="block" htmlFor={selectId}>
        Wiki-Seite
      </label>
      {targets.data ? (
        <WikiPageSelect
          id={selectId}
          name="wikiPageId"
          className="mt-2"
          targets={targets.data}
          emptyOptionLabel="Seite auswählen"
          defaultValue=""
          required
        />
      ) : (
        <div className="mt-2 h-10 animate-pulse rounded-secondary bg-neutral-900" />
      )}
      <small className="text-white/40">
        Die Seite wird mit ihren Unterseiten auf der Variantenseite eingebettet.
      </small>
    </>,
    { submitDisabled: !targets.data },
  );
};
