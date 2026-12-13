"use client";

import type { DialogFormRenderForm } from "@/modules/common/components/DialogForm";
import { api } from "@/trpc/react";
import { type Manufacturer, type Series } from "@sam-monorepo/database/browser";
import { useId } from "react";
import { VariantExternalLinkFields } from "./VariantExternalLinkFields";
import { VariantPriceFields } from "./VariantPriceFields";
import { VariantTagFields } from "./VariantTagFields";
import { VariantWikiPageField } from "./VariantWikiPageField";

interface Props {
  readonly manufacturerId: Manufacturer["id"];
  readonly seriesId: Series["id"];
  readonly renderForm: DialogFormRenderForm;
}

export const CreateVariantFields = ({
  manufacturerId,
  seriesId,
  renderForm,
}: Props) => {
  const nameField = useId();

  const manufacturer = api.manufacturer.getById.useQuery({
    id: manufacturerId,
  });
  const series = api.manufacturer.getSeriesByManufacturerId.useQuery({
    manufacturerId,
  });

  return renderForm(
    <>
      <label className="block">Hersteller</label>
      {manufacturer.isFetching ? (
        <div className="mt-2 h-10 animate-pulse rounded-secondary bg-neutral-900" />
      ) : (
        <p className="mt-2 w-full rounded-secondary bg-neutral-900 p-2 opacity-50">
          {manufacturer.data?.name || "???"}
        </p>
      )}

      <label className="mt-4 block">Serie</label>
      {series.isFetching ? (
        <div className="mt-2 h-10 animate-pulse rounded-secondary bg-neutral-900" />
      ) : (
        <p className="mt-2 w-full rounded-secondary bg-neutral-900 p-2 opacity-50">
          {series.data?.find((series) => series.id === seriesId)?.name || "???"}
        </p>
      )}

      <label className="mt-6 block" htmlFor={nameField}>
        Name
      </label>
      {series.isFetching ? (
        <div className="mt-2 h-10 animate-pulse rounded-secondary bg-neutral-900" />
      ) : (
        <input
          autoFocus
          className="mt-2 w-full rounded-secondary bg-neutral-900 p-2"
          defaultValue={
            series.data?.find((singleSeries) => singleSeries.id === seriesId)
              ?.name || ""
          }
          id={nameField}
          name="name"
          required
          type="text"
        />
      )}

      <label className="mt-6 block" htmlFor="status">
        Status
      </label>
      <select
        id="status"
        className="mt-2 w-full rounded-secondary bg-neutral-900 p-2"
        name="status"
      >
        <option value="FLIGHT_READY">Flight ready</option>
        <option value="NOT_FLIGHT_READY">Nicht flight ready</option>
      </select>
      <small className="text-white/40">optional</small>

      <VariantPriceFields />

      <VariantTagFields />

      <VariantExternalLinkFields />

      <VariantWikiPageField />
    </>,
    { submitDisabled: manufacturer.isFetching || series.isFetching },
  );
};
