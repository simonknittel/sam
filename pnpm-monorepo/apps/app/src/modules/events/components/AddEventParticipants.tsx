"use client";

import { CitizenInput } from "@/modules/citizen/components/CitizenInput";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import {
  DialogForm,
  type DialogFormRenderForm,
} from "@/modules/common/components/DialogForm";
import { RadioGroup } from "@/modules/common/components/form/RadioGroup";
import { Textarea } from "@/modules/common/components/form/Textarea";
import { api } from "@/trpc/react";
import type { Event } from "@sam-monorepo/database/browser";
import { EVENT_PARTICIPATION_TEXT_MAX_LENGTH } from "@sam-monorepo/domain";
import clsx from "clsx";
import { useState } from "react";
import { FaEnvelope, FaPlus, FaUserCheck } from "react-icons/fa";
import { addEventParticipants } from "../actions/addEventParticipants";
import { inviteEventParticipants } from "../actions/inviteEventParticipants";

enum AddMode {
  Invite = "invite",
  Add = "add",
}

const isAddMode = (value: string): value is AddMode =>
  Object.values<string>(AddMode).includes(value);

/** One stable action: the radio group "Art" sends the mode */
const submitParticipants = (formData: FormData) =>
  formData.get("mode") === AddMode.Add
    ? addEventParticipants(formData)
    : inviteEventParticipants(formData);

interface Props {
  readonly className?: string;
  readonly eventId: Event["id"];
}

export const AddEventParticipants = ({ className, eventId }: Props) => {
  const utils = api.useUtils();

  const handleSuccess = () => {
    /** Whoever was just added or invited must not show up in the next opening */
    void utils.events.getAddableParticipants.invalidate({ eventId });
  };

  return (
    <DialogForm
      trigger={
        <Button2
          variant={Button2Variant.Secondary}
          className={clsx(className)}
          title="Teilnehmer hinzufügen"
        >
          <FaPlus />
          <span className="hidden md:inline">Hinzufügen</span>
        </Button2>
      }
      heading="Teilnehmer hinzufügen"
      action={submitParticipants}
      hiddenFields={[{ name: "eventId", value: eventId }]}
      onSuccess={handleSuccess}
    >
      {(renderForm) => (
        <AddEventParticipantsFields eventId={eventId} renderForm={renderForm} />
      )}
    </DialogForm>
  );
};

interface FieldsProps {
  readonly eventId: Event["id"];
  readonly renderForm: DialogFormRenderForm;
}

/** Mounts at each open of the dialog, thus each open starts with "Einladen" */
const AddEventParticipantsFields = ({ eventId, renderForm }: FieldsProps) => {
  const [mode, setMode] = useState(AddMode.Invite);

  return renderForm(
    <>
      <div className="mb-4">
        <RadioGroup
          label="Art"
          name="mode"
          items={[
            {
              value: AddMode.Invite,
              label: "Einladen",
              icon: <FaEnvelope />,
              hint: "Die Citizen bekommen eine Benachrichtigung, um die Einladung anzunehmen oder abzulehnen.",
            },
            {
              value: AddMode.Add,
              label: "Direkt hinzufügen",
              icon: <FaUserCheck />,
              hint: "Die Citizen werden sofort dem Event hinzugefügt.",
            },
          ]}
          value={mode}
          onChange={(value) => {
            if (isAddMode(value)) setMode(value);
          }}
          equalWidth
        />
      </div>

      <ParticipantCitizenInput eventId={eventId} mode={mode} />

      {mode === AddMode.Invite ? (
        <Textarea
          key={AddMode.Invite}
          className="mt-4"
          name="message"
          label="Nachricht"
          hint={`optional, max. ${EVENT_PARTICIPATION_TEXT_MAX_LENGTH} Zeichen`}
          maxLength={EVENT_PARTICIPATION_TEXT_MAX_LENGTH}
          classNameTextarea="h-20"
        />
      ) : (
        <Textarea
          key={AddMode.Add}
          className="mt-4"
          name="comment"
          label="Kommentar"
          hint={`optional, max. ${EVENT_PARTICIPATION_TEXT_MAX_LENGTH} Zeichen`}
          maxLength={EVENT_PARTICIPATION_TEXT_MAX_LENGTH}
          classNameTextarea="h-20"
        />
      )}
    </>,
    mode === AddMode.Invite
      ? { submitLabel: "Einladen", submitIcon: <FaEnvelope /> }
      : { submitLabel: "Hinzufügen", submitIcon: <FaUserCheck /> },
  );
};

interface ParticipantCitizenInputProps {
  readonly eventId: Event["id"];
  readonly mode: AddMode;
}

/**
 * The dialog renders it only while it is open: the server gives the choices
 * at each opening, so a sign-up between two openings does not leave a stale
 * option behind.
 */
const ParticipantCitizenInput = ({
  eventId,
  mode,
}: ParticipantCitizenInputProps) => {
  const { isPending, data: addableParticipants } =
    api.events.getAddableParticipants.useQuery({ eventId });

  /** A second invitation of a citizen with an open invitation is skipped */
  const invitedCitizenIds = new Set(addableParticipants?.invitedCitizenIds);
  const selectableCitizenIds =
    mode === AddMode.Invite
      ? addableParticipants?.citizenIds.filter(
          (citizenId) => !invitedCitizenIds.has(citizenId),
        )
      : addableParticipants?.citizenIds;

  if (isPending || !selectableCitizenIds)
    return (
      /** Mirrors CitizenInput's own pending state, label included */
      <div>
        <span className="mb-1 block">Citizen (Handle)</span>
        <div className="h-10 animate-pulse rounded-secondary bg-neutral-900" />
      </div>
    );

  return (
    <CitizenInput
      name="citizenId"
      multiple
      selectableCitizenIds={selectableCitizenIds}
      autoFocus
    />
  );
};
