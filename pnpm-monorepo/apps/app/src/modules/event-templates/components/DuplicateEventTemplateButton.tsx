"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { DialogForm } from "@/modules/common/components/DialogForm";
import { TextInput } from "@/modules/common/components/form/TextInput";
import { FaRegCopy } from "react-icons/fa";
import { duplicateEventTemplate } from "../actions/duplicateEventTemplate";
import { EVENT_TEMPLATE_NAME_MAX_LENGTH } from "../utils/eventTemplateConstraints";

interface Props {
  readonly templateId: string;
  readonly name: string;
  readonly withLabel?: boolean;
}

export const DuplicateEventTemplateButton = ({
  templateId,
  name,
  withLabel,
}: Props) => (
  <DialogForm
    trigger={
      withLabel ? (
        <Button2 type="button" variant={Button2Variant.Secondary}>
          <FaRegCopy />
          Duplizieren
        </Button2>
      ) : (
        <Button2
          type="button"
          variant={Button2Variant.IconOnly}
          tooltip="Duplizieren"
        >
          <FaRegCopy />
        </Button2>
      )
    }
    heading="Vorlage duplizieren"
    action={duplicateEventTemplate}
    hiddenFields={[{ name: "sourceTemplateId", value: templateId }]}
    submitLabel="Duplizieren"
  >
    <p className="mb-4 text-sm text-neutral-400">
      {`Die Kopie übernimmt Beschreibung, Titelbild, Sichtbarkeit, Teilnahme- und Discord-Einstellungen, Aufstellung und Briefing von „${name}“, aber keine Freigaben. Sie gehört dir und ist damit zunächst nur für dich sichtbar.`}
    </p>

    <TextInput
      name="name"
      label="Name"
      defaultValue={`${name} (Kopie)`}
      maxLength={EVENT_TEMPLATE_NAME_MAX_LENGTH}
      required
      autoFocus
    />
  </DialogForm>
);
