import {
  AppId,
  CITIZEN_MENTION_PATTERN,
  getCitizenDisplayName,
  SearchContentType,
} from "@sam-monorepo/domain";
import { getReadableCitizenLogWhere } from "../../spynet/readableCitizenLogWhere.js";
import {
  toIds,
  withoutEmptyTexts,
  type SearchContentDefinition,
} from "../searchContentDefinition.js";

export const CITIZEN_SEARCH_CONTENT: SearchContentDefinition = {
  type: SearchContentType.Citizen,
  appId: AppId.Spynet,
  hasMeaning: false,
  isAllOrNothing: true,
  canOpenPages: () => true,
  /**
   * Not the Discord ID and the TeamSpeak ID: they have their own read
   * permissions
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
      },
    });

    return citizens.map((citizen) => ({
      id: citizen.id,
      title: citizen.handle || "Unbekannt",
      keywords: withoutEmptyTexts([
        citizen.communityMoniker,
        citizen.citizenRecord,
        citizen.spectrumId,
      ]),
      tags: [],
      body: "",
      context: null,
      date: null,
      path: `/app/spynet/citizen/${citizen.id}`,
      isCurrent: true,
    }));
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
      isCurrent: true,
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
      isCurrent: true,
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
