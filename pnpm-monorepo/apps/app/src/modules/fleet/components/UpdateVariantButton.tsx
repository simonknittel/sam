"use client";

import Button from "@/modules/common/components/Button";
import { DialogForm } from "@/modules/common/components/DialogForm";
import type { SeriesVariantRow } from "@sam-monorepo/application";
import clsx from "clsx";
import dynamic from "next/dynamic";
import { Suspense } from "react";
import { FaPen } from "react-icons/fa";
import { updateVariant } from "../actions/updateVariant";
import { VariantDialogLoading } from "./VariantDialogLoading";

const UpdateVariantFields = dynamic(() =>
  import("./UpdateVariantFields").then((mod) => mod.UpdateVariantFields),
);

interface Props {
  readonly className?: string;
  readonly variant: Pick<SeriesVariantRow, "id" | "tags" | "externalLinks">;
}

export const UpdateVariantButton = ({ className, variant }: Props) => (
  <div className={clsx(className, "flex justify-center")}>
    <DialogForm
      trigger={
        <Button variant="tertiary">
          <FaPen /> Bearbeiten
        </Button>
      }
      heading="Variante bearbeiten"
      action={updateVariant}
      hiddenFields={[{ name: "id", value: variant.id }]}
    >
      {(renderForm) => (
        <Suspense fallback={<VariantDialogLoading />}>
          <UpdateVariantFields variant={variant} renderForm={renderForm} />
        </Suspense>
      )}
    </DialogForm>
  </div>
);
