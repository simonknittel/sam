"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { DialogForm } from "@/modules/common/components/DialogForm";
import { type Manufacturer, type Series } from "@sam-monorepo/database/browser";
import clsx from "clsx";
import dynamic from "next/dynamic";
import { Suspense } from "react";
import { FaPlus } from "react-icons/fa";
import { createVariant } from "../actions/createVariant";
import { VariantDialogLoading } from "./VariantDialogLoading";

const CreateVariantFields = dynamic(() =>
  import("./CreateVariantFields").then((mod) => mod.CreateVariantFields),
);

interface Props {
  readonly className?: string;
  readonly manufacturerId: Manufacturer["id"];
  readonly seriesId: Series["id"];
}

export const CreateVariantButton = ({
  className,
  manufacturerId,
  seriesId,
}: Props) => (
  <div className={clsx(className, "flex justify-center")}>
    <DialogForm
      trigger={
        <Button2 variant={Button2Variant.Secondary} title="Variante anlegen">
          Anlegen <FaPlus />
        </Button2>
      }
      heading="Variante anlegen"
      action={createVariant}
      hiddenFields={[
        { name: "manufacturerId", value: manufacturerId },
        { name: "seriesId", value: seriesId },
      ]}
    >
      {(renderForm) => (
        <Suspense fallback={<VariantDialogLoading />}>
          <CreateVariantFields
            manufacturerId={manufacturerId}
            seriesId={seriesId}
            renderForm={renderForm}
          />
        </Suspense>
      )}
    </DialogForm>
  </div>
);
