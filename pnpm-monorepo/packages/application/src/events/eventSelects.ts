import type { Prisma } from "@sam-monorepo/database/client";
import { CITIZEN_REFERENCE_SELECT } from "../citizenReference.js";
import { EVENT_ACCESS_SELECT } from "./eventAccessFields.js";

/*
 * Event pages serialize these shapes into the browser, so a full Citizen or
 * Upload row here would ship a citizen's Discord id, Teamspeak id and SILC
 * balances with every event.
 */

/** A cover image as `getPublicUploadUrl()` and `next/image` need it */
const EVENT_COVER_IMAGE_SELECT = {
  id: true,
  mimeType: true,
} as const satisfies Prisma.UploadSelect;

const EVENT_PARTICIPANT_SELECT = {
  id: true,
  citizenId: true,
  discordUserId: true,
  comment: true,
  createdAt: true,
} as const satisfies Prisma.EventParticipantSelect;

export const EVENT_PAGE_RELATIONS_SELECT = {
  participants: {
    where: { cancelledAt: null },
    select: EVENT_PARTICIPANT_SELECT,
  },
  coverImage: { select: EVENT_COVER_IMAGE_SELECT },
} as const satisfies Prisma.EventSelect;

/**
 * The position tree is deliberately not part of it: only the lineup renders
 * it. `createdById` and `discordCreatorId` are records without rights: the
 * owner and the grants decide (see `eventMembership.ts`).
 */
export const EVENT_DETAILS_SELECT = {
  id: true,
  source: true,
  name: true,
  description: true,
  startTime: true,
  endTime: true,
  location: true,
  lineupEnabled: true,
  participationEnabled: true,
  applicationRequired: true,
  createdAt: true,
  createdById: true,
  discordId: true,
  discordCreatorId: true,
  discordGuildId: true,
  discordImage: true,
  discordPublishedId: true,
  discordPublishedAt: true,
  discordPublishedChannelId: true,
  discordPublishedLocation: true,
  ...EVENT_PAGE_RELATIONS_SELECT,
  ...EVENT_ACCESS_SELECT,
  createdBy: { select: CITIZEN_REFERENCE_SELECT },
} as const satisfies Prisma.EventSelect;

export type EventDetails = Prisma.EventGetPayload<{
  select: typeof EVENT_DETAILS_SELECT;
}>;
