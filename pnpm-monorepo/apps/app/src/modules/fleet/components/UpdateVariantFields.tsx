"use client";

import type { DialogFormRenderForm } from "@/modules/common/components/DialogForm";
import { api } from "@/trpc/react";
import type { SeriesVariantRow } from "@sam-monorepo/application";
import { useId } from "react";
import { VariantExternalLinkFields } from "./VariantExternalLinkFields";
import { VariantPriceFields } from "./VariantPriceFields";
import { VariantTagFields } from "./VariantTagFields";
import { VariantWikiPageField } from "./VariantWikiPageField";

interface Props {
  readonly variant: Pick<SeriesVariantRow, "id" | "tags" | "externalLinks">;
  readonly renderForm: DialogFormRenderForm;
}

export const UpdateVariantFields = ({ variant, renderForm }: Props) => {
  const _variant = api.variant.getById.useQuery({ id: variant.id });
  const nameId = useId();
  const statusId = useId();

  return renderForm(
    <>
      <label className="block" htmlFor={nameId}>
        Name
      </label>
      {_variant.isFetching ? (
        <div className="mt-2 h-10 animate-pulse rounded-secondary bg-neutral-900" />
      ) : (
        <input
          id={nameId}
          name="name"
          type="text"
          className="mt-2 w-full rounded-secondary bg-neutral-900 p-2"
          required
          autoFocus
          defaultValue={_variant.data?.name}
        />
      )}

      <label className="mt-6 block" htmlFor={statusId}>
        Status
      </label>
      {_variant.isFetching ? (
        <div className="mt-2 h-10 animate-pulse rounded-secondary bg-neutral-900" />
      ) : (
        <select
          id={statusId}
          name="status"
          className="mt-2 w-full rounded-secondary bg-neutral-900 p-2"
          defaultValue={_variant.data?.status || "FLIGHT_READY"}
          required
        >
          <option value="FLIGHT_READY">Flight ready</option>
          <option value="NOT_FLIGHT_READY">Nicht flight ready</option>
        </select>
      )}
      <small className="text-white/40">optional</small>

      <VariantPriceFields
        storePriceUsdCents={_variant.data?.storePriceUsdCents}
        inGamePriceAuec={_variant.data?.inGamePriceAuec}
        loading={_variant.isFetching}
      />

      <VariantTagFields
        initialTags={variant.tags.map((tag) => ({
          id: tag.id,
          key: tag.key,
          value: tag.value,
        }))}
      />

      <VariantExternalLinkFields
        initialLinks={variant.externalLinks.map((link) => ({
          id: link.id,
          serviceName: link.serviceName,
          url: link.url,
        }))}
      />

      <VariantWikiPageField
        currentWikiPageId={_variant.data?.wikiPageId}
        loading={_variant.isFetching}
      />
    </>,
    { submitDisabled: _variant.isFetching },
  );
};
