"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { DialogForm } from "@/modules/common/components/DialogForm";
import { TextInput } from "@/modules/common/components/form/TextInput";
import { type Manufacturer } from "@sam-monorepo/database/browser";
import { FaPlus } from "react-icons/fa";
import { createSeries } from "../actions/createSeries";

interface Props {
  readonly className?: string;
  readonly manufacturer: Pick<Manufacturer, "id" | "name">;
}

export const CreateSeriesButton = ({ className, manufacturer }: Props) => (
  <DialogForm
    trigger={
      <Button2
        className={className}
        variant={Button2Variant.Secondary}
        title="Serie anlegen"
      >
        Anlegen <FaPlus />
      </Button2>
    }
    heading="Serie anlegen"
    action={createSeries}
    hiddenFields={[{ name: "manufacturerId", value: manufacturer.id }]}
  >
    <dl>
      <dt className="text-white/90">Hersteller</dt>
      <dd className="mt-2 truncate" title={manufacturer.name}>
        {manufacturer.name}
      </dd>
    </dl>

    <TextInput name="name" label="Name" className="mt-4" required autoFocus />
  </DialogForm>
);
