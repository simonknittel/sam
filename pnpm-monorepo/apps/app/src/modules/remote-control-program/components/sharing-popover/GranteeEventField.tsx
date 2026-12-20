"use client";

import { Select } from "@/modules/common/components/form/Select";
import Note from "@/modules/common/components/Note";
import { SkeletonTile } from "@/modules/common/components/SkeletonTile";
import { formatDate } from "@/modules/common/utils/formatDate";
import { api } from "@/trpc/react";
import type { ShareGrantEvent } from "@sam-monorepo/application";
import { useId } from "react";
import { ShareGrantFormField } from "../../utils/shareGrantFormFields";
import { FieldError } from "./FieldError";

const LABEL = "Event";

interface Props {
  /** The event of the grant that the owner changes */
  readonly currentEvent: ShareGrantEvent | null;
  /** When the form has no event */
  readonly error: string | null;
  readonly onChange: () => void;
}

/**
 * The event of the grantee kind "Event-Teilnehmer": the events of the owner
 * that did not end, and the event of the current grant. This event is the
 * default, else the earliest start.
 */
export const GranteeEventField = ({ currentEvent, error, onChange }: Props) => {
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

  const events =
    currentEvent && !data.events.some((event) => event.id === currentEvent.id)
      ? [currentEvent, ...data.events]
      : data.events;

  if (events.length <= 0)
    return (
      <div>
        <p className="mb-1">{LABEL}</p>
        <p className="text-sm text-neutral-500">
          Du hast kein laufendes oder kommendes Event.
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
        defaultValue={currentEvent?.id ?? events[0]?.id}
        onChange={onChange}
      >
        {events.map((event) => (
          <option key={event.id} value={event.id}>
            {event.name} · {formatDate(event.startTime)}
          </option>
        ))}
      </Select>
      <FieldError message={error} />
    </div>
  );
};
