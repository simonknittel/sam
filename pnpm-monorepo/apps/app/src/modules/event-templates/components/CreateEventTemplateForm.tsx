"use client";

import { ActionErrorNote } from "@/modules/actions/components/ActionErrorNote";
import { useAction } from "@/modules/actions/utils/useAction";
import { TextInput } from "@/modules/common/components/form/TextInput";
import { ImageFormField } from "@/modules/common/components/ImageUpload";
import { SubmitButton } from "@/modules/common/components/SubmitButton";
import { EventTemplateDescriptionHint } from "@/modules/event-templates/components/EventTemplateDescriptionHint";
import { EventDescriptionField } from "@/modules/events/components/EventDescriptionField";
import { EVENT_COVER_IMAGE_FIELD } from "@/modules/events/utils/eventCoverImageField";
import clsx from "clsx";
import { FaSave } from "react-icons/fa";
import { createEventTemplate } from "../actions/createEventTemplate";
import { EVENT_TEMPLATE_NAME_MAX_LENGTH } from "../utils/eventTemplateConstraints";

interface Props {
  readonly className?: string;
  readonly onSuccess?: () => void;
}

export const CreateEventTemplateForm = ({ className, onSuccess }: Props) => {
  const { state, formAction, getDefaultValueWithFallback } = useAction(
    createEventTemplate,
    {
      errorToast: false,
      onSuccess,
    },
  );

  return (
    <form action={formAction} className={clsx(className)}>
      <TextInput
        name="name"
        label="Name"
        hint="Benennt die Vorlage und wird als Titel in das Event übernommen."
        maxLength={EVENT_TEMPLATE_NAME_MAX_LENGTH}
        defaultValue={getDefaultValueWithFallback("name", "")}
        required
        autoFocus
      />

      <EventDescriptionField
        hint={<EventTemplateDescriptionHint />}
        defaultValue={getDefaultValueWithFallback("description", "")}
        className="mt-4"
      />

      <ImageFormField
        {...EVENT_COVER_IMAGE_FIELD}
        name="coverImageId"
        className="mt-4"
      />

      <SubmitButton icon={<FaSave />} className="mt-4 ml-auto">
        Speichern
      </SubmitButton>

      <ActionErrorNote className="mt-4" state={state} />
    </form>
  );
};
