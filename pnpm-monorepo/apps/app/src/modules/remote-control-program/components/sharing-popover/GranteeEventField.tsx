"use client";

import { Select } from "@/modules/common/components/form/Select";
import Note from "@/modules/common/components/Note";
import { SkeletonTile } from "@/modules/common/components/SkeletonTile";
import { formatDate } from "@/modules/common/utils/formatDate";
import { api } from "@/trpc/react";
import { useId } from "react";
import { ShareGrantFormField } from "../../utils/shareGrantFormFields";
import { FieldError } from "./FieldError";

const LABEL = "Event";

interface Props {
  /** When the form has no event */
  readonly error: string | null;
  readonly onChange: () => void;
}

/**
 * The event of the grantee kind "Event-Teilnehmer": the events of the owner
 * that did not end. The earliest start is the default.
 */
export const GranteeEventField = ({ error, onChange }: Props) => {
  const id = useId();
  const { data, isPending, isError } =
    api.remoteControlProgram.listShareableEvents.useQuery(undefined, {
      // The popover shows the error at once
      retry: false,
    });

  if (isPending)
    return (
      <div>
        <p className="mb-1">{LABEL}</p>
        <SkeletonTile className="h-11" />
      </div>
    );

  if (isError)
    return (
      <div role="alert">
        <Note
          type="error"
          message="Deine Events konnten nicht geladen werden."
        />
      </div>
    );

  if (data.events.length <= 0)
    return (
      <div>
        <p className="mb-1">{LABEL}</p>
        <p className="text-sm text-neutral-500">
          Du hast kein laufendes oder kommendes Event, an dem du teilnimmst, das
          du managst oder das du organisierst.
        </p>
        <FieldError message={error} />
      </div>
    );

  return (
    <div>
      <label htmlFor={id} className="mb-1 block">
        {LABEL}
      </label>
      <Select
        id={id}
        name={ShareGrantFormField.EventId}
        defaultValue={data.events[0]?.id}
        onChange={onChange}
      >
        {data.events.map((event) => (
          <option key={event.id} value={event.id}>
            {event.name} · {formatDate(event.startTime)}
          </option>
        ))}
      </Select>
      <p className="mt-1 text-xs text-white/40">
        Teilnehmer, Manager und Organisator des Events sehen deine Live-Daten,
        solange sie dazugehören. Wer seine Teilnahme absagt, sieht sie nicht
        mehr.
      </p>
      <FieldError message={error} />
    </div>
  );
};
