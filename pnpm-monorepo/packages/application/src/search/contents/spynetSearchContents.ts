import { ConfirmationStatus } from "@sam-monorepo/database/browser";
import {
  AppId,
  CITIZEN_MENTION_PATTERN,
  getCitizenDisplayName,
  IDENTITY_LOG_TYPES,
  RestrictedKeywordKind,
  SearchContentType,
  type GenericCitizenLogType,
} from "@sam-monorepo/domain";
import { getReadableCitizenLogWhere } from "../../spynet/readableCitizenLogWhere.js";
import {
  toIds,
  withoutEmptyTexts,
  type SearchContentDefinition,
} from "../searchContentDefinition.js";

const toUniqueTexts = (texts: readonly (string | null)[]) => [
  ...new Set(withoutEmptyTexts(texts)),
];

export const CITIZEN_SEARCH_CONTENT: SearchContentDefinition = {
  type: SearchContentType.Citizen,
  appId: AppId.Spynet,
  hasMeaning: false,
  isAllOrNothing: true,
  canOpenPages: () => true,
  /**
   * The current and the earlier values. Only the confirmed ones, because the
   * others need the permission to confirm them (see
   * `getReadableCitizenLogWhere()`).
   */
  loadContents: async ({ prisma }) => {
    const citizens = await prisma.citizen.findMany({
      where: { deletedAt: null },
      select: {
        id: true,
        handle: true,
        communityMoniker: true,
        citizenRecord: true,
        spectrumId: true,
        discordId: true,
        teamspeakId: true,
        logs: {
          where: {
            type: { in: [...IDENTITY_LOG_TYPES] },
            confirmed: ConfirmationStatus.CONFIRMED,
          },
          orderBy: { createdAt: "desc" },
          select: { type: true, content: true },
        },
      },
    });

    return citizens.map((citizen) => {
      const getLoggedValues = (type: GenericCitizenLogType) =>
        citizen.logs
          .filter((log) => log.type === type)
          .map(({ content }) => content);

      return {
        id: citizen.id,
        title: citizen.handle || "Unbekannt",
        keywords: toUniqueTexts([
          citizen.communityMoniker,
          citizen.citizenRecord,
          citizen.spectrumId,
          ...getLoggedValues("handle"),
          ...getLoggedValues("community-moniker"),
          ...getLoggedValues("citizen-id"),
        ]),
        restrictedKeywords: {
          [RestrictedKeywordKind.DiscordId]: toUniqueTexts([
            citizen.discordId,
            ...getLoggedValues("discord-id"),
          ]),
          [RestrictedKeywordKind.TeamspeakId]: toUniqueTexts([
            citizen.teamspeakId,
            ...getLoggedValues("teamspeak-id"),
          ]),
        },
        tags: [],
        body: "",
        context: null,
        date: null,
        path: `/app/spynet/citizen/${citizen.id}`,
        status: null,
      };
    });
  },
  loadVisibleIds: async ({ prisma }, actor) =>
    actor.authorize("citizen", "read")
      ? toIds(
          await prisma.citizen.findMany({
            where: { deletedAt: null },
            select: { id: true },
          }),
        )
      : [],
};

export const ORGANIZATION_SEARCH_CONTENT: SearchContentDefinition = {
  type: SearchContentType.Organization,
  appId: AppId.Spynet,
  hasMeaning: false,
  isAllOrNothing: true,
  canOpenPages: () => true,
  loadContents: async ({ prisma }) => {
    const organizations = await prisma.organization.findMany({
      select: { id: true, name: true, spectrumId: true },
    });

    return organizations.map((organization) => ({
      id: organization.id,
      title: organization.name,
      keywords: withoutEmptyTexts([organization.spectrumId]),
      tags: [],
      body: "",
      context: organization.spectrumId,
      date: null,
      path: `/app/spynet/organization/${organization.id}`,
      status: null,
    }));
  },
  loadVisibleIds: async ({ prisma }, actor) =>
    actor.authorize("organization", "read")
      ? toIds(await prisma.organization.findMany({ select: { id: true } }))
      : [],
};

const NOTE_LOG_TYPE = "note";

export const NOTE_SEARCH_CONTENT: SearchContentDefinition = {
  type: SearchContentType.Note,
  appId: AppId.Spynet,
  hasMeaning: true,
  isAllOrNothing: false,
  canOpenPages: () => true,
  loadContents: async ({ prisma }) => {
    const citizens = await prisma.citizen.findMany({
      where: { deletedAt: null, spectrumId: { not: null } },
      select: { id: true, spectrumId: true, handle: true, deletedAt: true },
    });
    const namesBySpectrumId = new Map(
      citizens.map((citizen) => [
        citizen.spectrumId,
        getCitizenDisplayName(citizen),
      ]),
    );
    const notes = await prisma.citizenLog.findMany({
      where: { type: NOTE_LOG_TYPE, citizen: { deletedAt: null } },
      select: {
        id: true,
        citizenId: true,
        content: true,
        createdAt: true,
        citizen: { select: { id: true, handle: true, deletedAt: true } },
        noteType: { select: { name: true } },
      },
    });

    return notes.map((note) => ({
      id: note.id,
      title: `Notiz zu ${getCitizenDisplayName(note.citizen)}`,
      keywords: [],
      tags: [],
      // Who reads a note can also see the citizens, but not the organizations
      body: (note.content ?? "").replaceAll(
        new RegExp(CITIZEN_MENTION_PATTERN, "g"),
        (mention, spectrumId: string) =>
          namesBySpectrumId.get(spectrumId) ?? mention,
      ),
      context: note.noteType?.name ?? null,
      date: note.createdAt,
      path: `/app/spynet/citizen/${note.citizenId}/notes`,
      status: null,
    }));
  },
  /** Each view of the notes also needs the permission for the citizens */
  loadVisibleIds: async (context, actor) =>
    actor.authorize("citizen", "read")
      ? toIds(
          await context.prisma.citizenLog.findMany({
            where: {
              AND: [
                { citizen: { deletedAt: null } },
                await getReadableCitizenLogWhere(context, actor, [
                  NOTE_LOG_TYPE,
                ]),
              ],
            },
            select: { id: true },
          }),
        )
      : [],
};
