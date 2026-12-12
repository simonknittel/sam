import { prisma } from "@sam-monorepo/database";
import {
  AccessGrantGranteeKind,
  AccessGrantLevel,
  WikiPageVisibility,
} from "@sam-monorepo/database/client";
import {
  AccessItemKind,
  AuditEventType,
  FavoriteSubject,
} from "@sam-monorepo/domain";
import { beforeEach, describe, expect, test } from "vitest";
import { accessOwnerData } from "../../test/accessData.js";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { NotFoundError } from "../errors.js";
import {
  EventTemplateSharing,
  EventTemplateStatus,
} from "../eventTemplates/eventTemplateFilters.js";
import {
  findEventTemplateListRows,
  findUsableEventTemplates,
} from "../eventTemplates/eventTemplateRows.js";
import type { FavoriteHost } from "./favoriteSubjects.js";
import { findOwnFavoriteSubjectIds } from "./findOwnFavoriteSubjectIds.js";
import { updateFavorite } from "./updateFavorite.js";

const VISIBLE_APP_KEY = "integrated:wiki";

const createHost = (): FavoriteHost => ({
  findVisibleAppKeys: async () => new Set([VISIBLE_APP_KEY]),
});

const createCitizenActor = async (handle: string) => {
  const citizen = await prisma.citizen.create({ data: { handle } });

  return {
    citizen,
    actor: createTestActor({ userId: `${handle}-user`, citizen }),
  };
};

beforeEach(async () => {
  await truncateAllTables();
});

describe("the state save", () => {
  test("repeated calls keep the state and write one audit event for each change", async () => {
    const { citizen, actor } = await createCitizenActor("reader");
    const page = await prisma.wikiPage.create({
      data: {
        title: "Hangar",
        slug: "hangar",
        visibility: WikiPageVisibility.RESTRICTED,
        accessGrants: {
          create: {
            granteeKind: AccessGrantGranteeKind.everyone,
            level: AccessGrantLevel.view,
          },
        },
      },
    });
    const { context, auditEvents } = createTestApplicationContext();
    const save = (isFavorite: boolean) =>
      updateFavorite(
        context,
        actor,
        {
          subject: FavoriteSubject.WikiPage,
          subject_id: page.id,
          is_favorite: isFavorite,
        },
        createHost(),
      );

    await expect(save(true)).resolves.toMatchObject({ changed: true });
    await expect(save(true)).resolves.toMatchObject({ changed: false });
    expect(
      await findOwnFavoriteSubjectIds(context, actor, FavoriteSubject.WikiPage),
    ).toEqual(new Set([page.id]));

    await expect(save(false)).resolves.toMatchObject({ changed: true });
    await expect(save(false)).resolves.toEqual({
      subject: FavoriteSubject.WikiPage,
      subject_id: page.id,
      is_favorite: false,
      changed: false,
    });
    expect(
      await findOwnFavoriteSubjectIds(context, actor, FavoriteSubject.WikiPage),
    ).toEqual(new Set());

    expect(auditEvents).toEqual(
      [true, false].map((isFavorite) => ({
        type: AuditEventType.FAVORITE_UPDATED,
        data: {
          citizenId: citizen.id,
          subject: FavoriteSubject.WikiPage,
          subjectId: page.id,
          isFavorite,
          eventId: undefined,
        },
        createdById: actor.userId,
      })),
    );
  });

  test("the read gives the favorites of one kind and of one citizen", async () => {
    const { citizen, actor } = await createCitizenActor("reader");
    const { citizen: otherCitizen } = await createCitizenActor("other");
    const page = await prisma.wikiPage.create({
      data: { title: "Hangar", slug: "hangar" },
    });
    await prisma.favorite.createMany({
      data: [
        { citizenId: citizen.id, appKey: VISIBLE_APP_KEY },
        { citizenId: citizen.id, wikiPageId: page.id },
        { citizenId: otherCitizen.id, appKey: "integrated:tasks" },
      ],
    });
    const { context } = createTestApplicationContext();

    await expect(
      findOwnFavoriteSubjectIds(context, actor, FavoriteSubject.App),
    ).resolves.toEqual(new Set([VISIBLE_APP_KEY]));
  });
});

describe("the access checks", () => {
  test("an app needs a key of the visible apps", async () => {
    const { actor } = await createCitizenActor("reader");
    const { context } = createTestApplicationContext();
    const host = createHost();

    await expect(
      updateFavorite(
        context,
        actor,
        {
          subject: FavoriteSubject.App,
          subject_id: VISIBLE_APP_KEY,
          is_favorite: true,
        },
        host,
      ),
    ).resolves.toMatchObject({ changed: true });

    await expect(
      updateFavorite(
        context,
        actor,
        {
          subject: FavoriteSubject.App,
          subject_id: "integrated:iam",
          is_favorite: true,
        },
        host,
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(
      await findOwnFavoriteSubjectIds(context, actor, FavoriteSubject.App),
    ).toEqual(new Set([VISIBLE_APP_KEY]));
  });

  test("a wiki page needs the read access, also to remove the favorite", async () => {
    const { citizen, actor } = await createCitizenActor("reader");
    const { citizen: owner } = await createCitizenActor("owner");
    const restrictedPage = await prisma.wikiPage.create({
      data: {
        title: "Geheim",
        slug: "geheim",
        visibility: WikiPageVisibility.RESTRICTED,
        ...accessOwnerData(AccessItemKind.WikiPage, owner.id),
      },
    });
    await prisma.favorite.create({
      data: { citizenId: citizen.id, wikiPageId: restrictedPage.id },
    });
    const { context, auditEvents } = createTestApplicationContext();

    await expect(
      updateFavorite(
        context,
        actor,
        {
          subject: FavoriteSubject.WikiPage,
          subject_id: restrictedPage.id,
          is_favorite: false,
        },
        createHost(),
      ),
    ).rejects.toBeInstanceOf(NotFoundError);
    expect(
      await findOwnFavoriteSubjectIds(context, actor, FavoriteSubject.WikiPage),
    ).toEqual(new Set([restrictedPage.id]));
    expect(auditEvents).toEqual([]);
  });

  test("an event template needs the view access, also when it is deleted", async () => {
    const { citizen, actor } = await createCitizenActor("organizer");
    const { citizen: otherCitizen } = await createCitizenActor("other");
    const ownTemplate = await prisma.eventTemplate.create({
      data: {
        name: "Bunker",
        deletedAt: TEST_NOW,
        ...accessOwnerData(AccessItemKind.EventTemplate, citizen.id),
      },
    });
    const otherTemplate = await prisma.eventTemplate.create({
      data: {
        name: "Rennen",
        ...accessOwnerData(AccessItemKind.EventTemplate, otherCitizen.id),
      },
    });
    const { context } = createTestApplicationContext();
    const save = (templateId: string) =>
      updateFavorite(
        context,
        actor,
        {
          subject: FavoriteSubject.EventTemplate,
          subject_id: templateId,
          is_favorite: true,
        },
        createHost(),
      );

    await expect(save(ownTemplate.id)).resolves.toMatchObject({
      changed: true,
    });
    await expect(save(otherTemplate.id)).rejects.toBeInstanceOf(NotFoundError);
    expect(
      await findOwnFavoriteSubjectIds(
        context,
        actor,
        FavoriteSubject.EventTemplate,
      ),
    ).toEqual(new Set([ownTemplate.id]));
  });
});

test("the template list shows the favorites first, and the template choice marks them", async () => {
  const { citizen, actor } = await createCitizenActor("organizer");
  const [alpha, bravo, charlie] = await Promise.all(
    ["Alpha", "Bravo", "Charlie"].map((name) =>
      prisma.eventTemplate.create({
        data: {
          name,
          ...accessOwnerData(AccessItemKind.EventTemplate, citizen.id),
        },
      }),
    ),
  );
  if (!alpha || !bravo || !charlie) throw new Error("Missing template");
  const { context } = createTestApplicationContext();
  await updateFavorite(
    context,
    actor,
    {
      subject: FavoriteSubject.EventTemplate,
      subject_id: charlie.id,
      is_favorite: true,
    },
    createHost(),
  );

  const usableTemplates = await findUsableEventTemplates(context, actor);
  expect(
    usableTemplates.map((template) => [template.name, template.isFavorite]),
  ).toEqual([
    ["Alpha", false],
    ["Bravo", false],
    ["Charlie", true],
  ]);

  const listEntries = await findEventTemplateListRows(context, actor, {
    status: EventTemplateStatus.Active,
    sharing: EventTemplateSharing.All,
    ownerId: null,
    query: null,
  });
  expect(listEntries.map((entry) => entry.template.name)[0]).toBe("Charlie");
  expect(listEntries.filter((entry) => entry.isFavorite)).toHaveLength(1);
});
