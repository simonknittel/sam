"use client";

import { toastWarning } from "@/modules/actions/utils/toastWarning";
import { useAction } from "@/modules/actions/utils/useAction";
import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import { Button2 } from "@/modules/common/components/Button2";
import { ConfirmActionButton } from "@/modules/common/components/ConfirmActionButton";
import { TextInput } from "@/modules/common/components/form/TextInput";
import { SubmitButton } from "@/modules/common/components/SubmitButton";
import { Tile, TileVariant } from "@/modules/common/components/Tile";
import { deleteEvent } from "@/modules/events/actions/deleteEvent";
import { updateEvent } from "@/modules/events/actions/updateEvent";
import { updateEventVisibility } from "@/modules/events/actions/updateEventVisibility";
import { EventDescriptionTextarea } from "@/modules/events/components/EventDescriptionField";
import { EventDescriptionHint } from "@/modules/events/components/EventDescriptionHint";
import { EventDescriptionPreview } from "@/modules/events/components/EventDescriptionPreview";
import { useEventDescription } from "@/modules/events/hooks/useEventDescription";
import { EventVisibility } from "@sam-monorepo/database/browser";
import { EVENT_NAME_MAX_LENGTH } from "@sam-monorepo/domain";
import clsx from "clsx";
import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { FaSave, FaTrash } from "react-icons/fa";
import { SETTINGS_SECTIONS } from "../utils/settingsSections";
import { EventDateTimeField } from "./EventDateTimeField";
import { EventVisibilityFields } from "./EventVisibilityFields";

interface Props {
  readonly className?: string;
  readonly event: {
    readonly id: string;
    readonly name: string;
    readonly description: string | null;
    /** Europe/Berlin wall time in datetime-local format */
    readonly startTime: string;
    readonly endTime: string;
    readonly visibility: EventVisibility;
    readonly visibilityRoleIds: string[];
    readonly isPublishedOnDiscord: boolean;
  };
  /**
   * Rendered by the page: it needs the count of the active sign-ups and the
   * rules of the positions
   */
  readonly participationTile: ReactNode;
  /**
   * Rendered by the page: it needs a live channel list from Discord and
   * therefore stays a Server Component.
   */
  readonly discordPublishing: ReactNode;
  /**
   * Rendered by the page: its contents are permission gated, and the page shows
   * the same tile on events that are over — where the settings form itself is
   * gone.
   */
  readonly actionsTile?: ReactNode;
}

/** Each tile saves only its own fields */
export const EventSettings = ({
  className,
  event,
  participationTile,
  discordPublishing,
  actionsTile,
}: Props) => {
  const router = useRouter();
  const { formAction, getDefaultValueWithFallback } = useAction(updateEvent);

  const defaultDescription = getDefaultValueWithFallback(
    "description",
    event.description ?? "",
  );
  const { description, setDescription, textareaRef } =
    useEventDescription(defaultDescription);

  return (
    <div className={clsx("flex flex-col gap-2", className)}>
      <Tile
        id={SETTINGS_SECTIONS.masterData.id}
        heading={SETTINGS_SECTIONS.masterData.label}
      >
        <form action={formAction}>
          <input type="hidden" name="eventId" value={event.id} />

          <TextInput
            name="name"
            label="Titel"
            maxLength={EVENT_NAME_MAX_LENGTH}
            defaultValue={getDefaultValueWithFallback("name", event.name)}
            required
          />

          <EventDescriptionTextarea
            hint={<EventDescriptionHint />}
            defaultValue={defaultDescription}
            description={description}
            onDescriptionChange={setDescription}
            ref={textareaRef}
            className="mt-4"
          />

          <div className="mt-4 flex flex-col gap-4 md:flex-row">
            <EventDateTimeField
              name="startTime"
              label="Start"
              defaultValue={getDefaultValueWithFallback(
                "startTime",
                event.startTime,
              )}
              className="flex-1"
              required
            />

            <EventDateTimeField
              name="endTime"
              label="Ende"
              defaultValue={getDefaultValueWithFallback(
                "endTime",
                event.endTime,
              )}
              className="flex-1"
              required
            />
          </div>

          <SubmitButton icon={<FaSave />} className="mt-4 ml-auto">
            Speichern
          </SubmitButton>
        </form>
      </Tile>

      <VisibilityTile event={event} />

      {participationTile}

      <Tile
        id={SETTINGS_SECTIONS.discord.id}
        heading={SETTINGS_SECTIONS.discord.label}
      >
        {discordPublishing}

        <EventDescriptionPreview
          description={description}
          eventId={event.id}
          className="mt-6"
        />
      </Tile>

      {actionsTile}

      <Tile
        id={SETTINGS_SECTIONS.dangerZone.id}
        heading={SETTINGS_SECTIONS.dangerZone.label}
        variant={TileVariant.Danger}
      >
        <ConfirmActionButton
          action={deleteEvent}
          hiddenFields={[{ name: "eventId", value: event.id }]}
          trigger={(isDeletePending) => (
            <Button2 type="submit" disabled={isDeletePending}>
              {isDeletePending ? <AsciiSpinner /> : <FaTrash />}
              Event löschen
            </Button2>
          )}
          title="Event löschen?"
          description={
            <>
              Willst du das Event{" "}
              <span className="font-bold">{event.name}</span> löschen?
            </>
          }
          confirmLabel="Löschen"
          onSuccess={() => router.push("/app/events")}
        />
      </Tile>
    </div>
  );
};

interface VisibilityTileProps {
  readonly event: Props["event"];
}

/**
 * A restriction does not narrow a published event on Discord, thus the tile
 * says it out loud
 */
const VisibilityTile = ({ event }: VisibilityTileProps) => {
  const { formAction } = useAction(updateEventVisibility, {
    onSuccess: (formData) => {
      if (
        event.isPublishedOnDiscord &&
        event.visibility === EventVisibility.PUBLIC &&
        formData.get("visibility") === EventVisibility.RESTRICTED
      )
        toastWarning(
          "Das Event bleibt auf Discord für alle Mitglieder des Servers sichtbar. Entferne es dort, wenn das nicht gewollt ist.",
        );
    },
  });
  const [visibility, setVisibility] = useState<string>(event.visibility);

  return (
    <Tile
      id={SETTINGS_SECTIONS.visibility.id}
      heading={SETTINGS_SECTIONS.visibility.label}
    >
      <form action={formAction}>
        <input type="hidden" name="eventId" value={event.id} />

        <EventVisibilityFields
          label="Sichtbarkeit"
          visibility={visibility}
          onVisibilityChange={setVisibility}
          defaultRoleIds={event.visibilityRoleIds}
        />

        <SubmitButton icon={<FaSave />} className="mt-4 ml-auto">
          Speichern
        </SubmitButton>
      </form>
    </Tile>
  );
};
