"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { DialogForm } from "@/modules/common/components/DialogForm";
import { TextInput } from "@/modules/common/components/form/TextInput";
import { FaRegSave } from "react-icons/fa";
import { createEventTemplateFromEvent } from "../actions/createEventTemplateFromEvent";
import { EVENT_TEMPLATE_NAME_MAX_LENGTH } from "../utils/eventTemplateConstraints";

interface Props {
  readonly eventId: string;
  readonly name: string;
}

export const SaveEventAsTemplateButton = ({ eventId, name }: Props) => (
  <DialogForm
    trigger={
      <Button2 type="button" variant={Button2Variant.Secondary}>
        <FaRegSave />
        Als Vorlage speichern
      </Button2>
    }
    heading="Event als Vorlage speichern"
    action={createEventTemplateFromEvent}
    hiddenFields={[{ name: "sourceEventId", value: eventId }]}
  >
    <p className="mb-4 text-sm text-neutral-400">
      {`Die Vorlage übernimmt Beschreibung, Titelbild, Sichtbarkeit, Teilnahme- und Discord-Einstellungen, Aufstellung und Briefing von „${name}“, aber weder Teilnehmer noch Besetzung der Aufstellung. Sie gehört dir und ist damit zunächst nur für dich sichtbar.`}
    </p>

    <TextInput
      name="name"
      label="Name"
      defaultValue={name}
      maxLength={EVENT_TEMPLATE_NAME_MAX_LENGTH}
      required
      autoFocus
    />
  </DialogForm>
);
