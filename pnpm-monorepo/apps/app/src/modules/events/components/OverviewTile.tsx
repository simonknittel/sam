import { env } from "@/env";
import { CitizenLink } from "@/modules/common/components/CitizenLink";
import { DiscordButton } from "@/modules/common/components/DiscordButton";
import { DiscordMarkdown } from "@/modules/common/components/DiscordMarkdown";
import { AttachedImageUpload } from "@/modules/common/components/ImageUpload";
import { formatDate } from "@/modules/common/utils/formatDate";
import { getPublicUploadUrl } from "@/modules/common/utils/getPublicUploadUrl";
import {
  EventUploadAttribute,
  UploadTargetType,
} from "@/modules/common/utils/uploadTarget";
import { getAccessOwner, type EventDetails } from "@sam-monorepo/application";
import { EventSource } from "@sam-monorepo/database/client";
import { getGuildScheduledEventPath } from "@sam-monorepo/domain";
import clsx from "clsx";
import Image from "next/image";
import { DownloadEventButton } from "./DownloadEventButton";

interface Props {
  readonly className?: string;
  readonly event: EventDetails;
  readonly showCoverUpload?: boolean;
}

export const OverviewTile = ({ className, event, showCoverUpload }: Props) => {
  const showActions = event.startTime > new Date();
  const owner = getAccessOwner(event.accessGrants);

  return (
    <section
      className={clsx(
        "overflow-auto rounded-primary bg-neutral-800/50",
        className,
      )}
      style={{
        gridArea: "overview",
      }}
    >
      {showCoverUpload && (
        <AttachedImageUpload
          label="Titelbild"
          target={{
            resourceType: UploadTargetType.Event,
            resourceId: event.id,
            resourceAttribute: EventUploadAttribute.CoverImage,
          }}
          imageId={event.coverImage?.id}
          imageMimeType={event.coverImage?.mimeType}
          width={800}
          height={320}
          className={clsx(
            "bg-black text-neutral-500 transition-colors hover:text-neutral-300",
            {
              "flex h-40 items-center justify-center after:content-['Titelbild_hochladen']":
                !event.coverImage,
            },
          )}
          imageClassName="w-full"
          pendingClassName="h-40"
        />
      )}

      {!showCoverUpload && (event.coverImage || event.discordImage) && (
        <Image
          src={
            event.coverImage
              ? getPublicUploadUrl(event.coverImage.id)
              : `https://cdn.discordapp.com/guild-events/${event.discordId}/${event.discordImage}.webp?size=1024`
          }
          alt=""
          // Discord recommends 800x320px; app covers follow the same ratio
          width={800}
          height={320}
          className="w-full flex-initial"
          priority
          unoptimized={
            event.coverImage
              ? ["image/svg+xml", "image/gif"].includes(
                  event.coverImage.mimeType,
                )
              : false
          }
        />
      )}

      <div className="p-4">
        <h1 className="font-mono font-bold uppercase">{event.name}</h1>

        {event.description && (
          <DiscordMarkdown className="mt-4">
            {event.description}
          </DiscordMarkdown>
        )}

        <dl className="mt-4">
          <dt className="font-mono text-xs text-neutral-500 uppercase">
            Start
          </dt>
          <dd>{formatDate(event.startTime, "long_with_year")}</dd>

          <dt className="mt-4 font-mono text-xs text-neutral-500 uppercase">
            Ende
          </dt>
          <dd>{formatDate(event.endTime, "long_with_year") || "-"}</dd>

          {event.source === EventSource.DISCORD && (
            <>
              <dt className="mt-4 font-mono text-xs text-neutral-500 uppercase">
                Ort
              </dt>
              <dd>{event.location || "-"}</dd>
            </>
          )}

          <dt className="mt-4 font-mono text-xs text-neutral-500 uppercase">
            Organisator
          </dt>
          <dd>{owner ? <CitizenLink citizen={owner} /> : "-"}</dd>

          <dt className="mt-4 font-mono text-xs text-neutral-500 uppercase">
            Erstellt am
          </dt>
          <dd>{formatDate(event.createdAt) || "-"}</dd>
        </dl>

        {showActions && (
          <div className="mt-4 flex flex-col gap-2">
            <DownloadEventButton event={event} />

            {event.discordGuildId && event.discordId && (
              <DiscordButton
                path={`events/${event.discordGuildId}/${event.discordId}`}
              />
            )}

            {/* App events the organizer published to the guild themselves */}
            {event.discordPublishedId && (
              <DiscordButton
                path={getGuildScheduledEventPath(
                  env.DISCORD_GUILD_ID,
                  event.discordPublishedId,
                )}
              />
            )}
          </div>
        )}
      </div>
    </section>
  );
};
