"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import {
  DialogForm,
  DialogFormErrorDisplay,
} from "@/modules/common/components/DialogForm";
import { FaRegCopy } from "react-icons/fa";
import { duplicateFlow } from "../actions/duplicateFlow";
import { FlowNameAndSlugFields } from "./FlowNameAndSlugFields";

interface Props {
  readonly source: {
    readonly id: string;
    readonly name: string;
  };
}

export const DuplicateFlowButton = ({ source }: Props) => (
  <DialogForm
    trigger={
      <Button2
        type="button"
        variant={Button2Variant.IconOnly}
        tooltip="Duplizieren"
      >
        <FaRegCopy />
      </Button2>
    }
    heading="Karrierebaum duplizieren"
    action={duplicateFlow}
    hiddenFields={[{ name: "sourceFlowId", value: source.id }]}
    errorDisplay={DialogFormErrorDisplay.Inline}
  >
    <p className="mb-4 text-sm text-neutral-400">
      {`Die Kopie übernimmt alle Knoten und Verbindungen von „${source.name}“, `}
      aber keine Berechtigungen. Sie ist damit zunächst nur für Verwaltende
      sichtbar.
    </p>

    <FlowNameAndSlugFields initialName={`${source.name} (Kopie)`} />
  </DialogForm>
);
