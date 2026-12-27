import { prisma } from "@sam-monorepo/database";
import {
  AccessGrantGranteeKind,
  AccessGrantLevel,
  ConfirmationStatus,
  EventSource,
  TaskRewardType,
  TaskVisibility,
  WikiPageNamespace,
  WikiPageVisibility,
} from "@sam-monorepo/database/browser";
import type { Prisma } from "@sam-monorepo/database/client";
import {
  AccessItemKind,
  createDashboardTemplateDocument,
  DashboardSpacing,
  DashboardTemplateId,
  RestrictedKeywordKind,
  SearchContentAge,
  SearchContentType,
  SearchMatchKind,
  SearchPlace,
  toEventContainer,
  WikiScopeKind,
} from "@sam-monorepo/domain";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { accessOwnerData, eventAccessData } from "../../test/accessData.js";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import type { Actor } from "../actor.js";
import type {
  LogArguments,
  SearchContent,
  SearchEnginePageRequest,
  SearchEngineRequest,
} from "../context.js";
import { ConflictError, ForbiddenError } from "../errors.js";
import { findSpynetSearchHits } from "../spynet/findSpynetSearchHits.js";
import {
  searchCitizensAndOrganizations,
  SpynetSearchInclude,
} from "../spynet/searchCitizensAndOrganizations.js";
import { searchWiki } from "../wiki/searchWiki.js";
import type { WikiScopeTarget } from "../wiki/wikiScope.js";
import { findWikiSearchResults } from "../wiki/wikiSearch.js";
import { findLinkedSearchHits, findSearchHits } from "./findSearchHits.js";
import { findSearchResults } from "./findSearchResults.js";
import { listSearchContentTypes } from "./listSearchContentTypes.js";
import { searchContent } from "./searchContent.js";
import { GLOBAL_SEARCH_CONTENT_TYPES } from "./searchContentDefinitions.js";
import { synchronizeSearchIndex } from "./synchronizeSearchIndex.js";

const HOUR = 60 * 60 * 1_000;

const VIEWER = { id: "viewer-citizen", handle: "viewer" };
const OWNER = { id: "owner-citizen", handle: "owner" };

/**
 * A search engine that finds all items of the index for each search. With
 * `ignoresScope`, it also gives the items that the caller did not permit.
 */
const createSearchStack = ({
  ignoresScope = false,
  failsByMeaning = false,
} = {}) => {
  let contents: readonly SearchContent[] = [];
  const requests: SearchEngineRequest[] = [];

  const findInScope = ({ scope }: Pick<SearchEngineRequest, "scope">) =>
    contents
      .filter(
        ({ type, id }) =>
          ignoresScope || scope.types.includes(type) || scope.ids.includes(id),
      )
      .map(({ type, id, title, context, date, path, status }) => ({
        type,
        id,
        title,
        markedTitle: title,
        matchedKeywords: [],
        matchedTags: [],
        context,
        date,
        path,
        status,
        preview: null,
      }));

  const find = async (request: SearchEngineRequest) => {
    requests.push(request);
    return findInScope(request);
  };

  const findPage = async (request: SearchEnginePageRequest) => {
    const { page, pageSize } = request;
    const hits = findInScope(request);

    return {
      hits: hits.slice((page - 1) * pageSize, page * pageSize),
      totalCount: hits.length,
    };
  };

  const { context } = createTestApplicationContext({
    searchEngine: {
      findExact: find,
      findExactPage: findPage,
      findByMeaning: failsByMeaning
        ? () => Promise.reject(new Error("Timeout"))
        : find,
    },
    searchIndex: {
      getState: async () => ({ busySince: null, recentErrorCodes: [] }),
      synchronize: async (newContents) => {
        contents = newContents;
        return { updatedCount: newContents.length, deletedCount: 0 };
      },
    },
  });

  return { context, requests };
};

const createActorWith = (
  permissionStrings: readonly string[],
  options: Partial<Parameters<typeof createTestActor>[0]> = {},
) =>
  createTestActor({
    userId: "viewer",
    citizen: VIEWER,
    permissionStrings,
    ...options,
  });

/**
 * One item of each type that everyone with the permission of its app can see,
 * and one that only its owner or a role can see. The ids name them. The wiki
 * needs no permission, thus each actor sees "wiki-open".
 */
const createItems = async () => {
  await prisma.citizen.createMany({ data: [VIEWER, OWNER] });
  await prisma.organization.create({
    data: { id: "organization", name: "Orga", spectrumId: "ORGA" },
  });

  await prisma.noteType.create({ data: { id: "note-type", name: "Notiz" } });
  await prisma.classificationLevel.createMany({
    data: [
      { id: "level-open", name: "Offen" },
      { id: "level-secret", name: "Geheim" },
    ],
  });
  await prisma.citizenLog.createMany({
    data: [
      { id: "note-open", classificationLevelId: "level-open" },
      { id: "note-secret", classificationLevelId: "level-secret" },
    ].map((note) => ({
      ...note,
      type: "note",
      citizenId: OWNER.id,
      noteTypeId: "note-type",
      content: "Text",
      confirmed: ConfirmationStatus.CONFIRMED,
      confirmedAt: TEST_NOW,
    })),
  });

  await prisma.role.create({ data: { id: "role", name: "Pilot" } });

  await prisma.wikiPage.create({
    data: {
      id: "wiki-open",
      title: "Offen",
      slug: "offen",
      visibility: WikiPageVisibility.RESTRICTED,
      accessGrants: {
        create: [
          {
            granteeKind: AccessGrantGranteeKind.everyone,
            level: AccessGrantLevel.view,
          },
        ],
      },
    },
  });
  await prisma.wikiPage.create({
    data: {
      id: "wiki-secret",
      title: "Geheim",
      slug: "geheim",
      visibility: WikiPageVisibility.RESTRICTED,
      accessGrants: {
        create: [
          {
            granteeKind: AccessGrantGranteeKind.role,
            granteeRoleId: "role",
            level: AccessGrantLevel.view,
          },
        ],
      },
    },
  });

  const eventFields = {
    source: EventSource.APP,
    startTime: new Date(TEST_NOW.getTime() + HOUR),
  };
  await prisma.event.create({
    data: {
      id: "event-open",
      name: "Offen",
      ...eventFields,
      ...eventAccessData({ ownerId: OWNER.id }),
    },
  });
  await prisma.event.create({
    data: {
      id: "event-secret",
      name: "Geheim",
      ...eventFields,
      ...eventAccessData({
        ownerId: OWNER.id,
        isPublic: false,
        viewerRoleIds: ["role"],
      }),
    },
  });
  await prisma.wikiPage.create({
    data: {
      id: "briefing",
      title: "Briefing",
      slug: "briefing",
      namespace: WikiPageNamespace.EVENT,
      eventId: "event-open",
    },
  });
  await prisma.eventTemplate.create({
    data: {
      id: "event-template-secret",
      name: "Vorlage",
      ...accessOwnerData(AccessItemKind.EventTemplate, OWNER.id),
    },
  });

  const reward = {
    rewardType: TaskRewardType.TEXT,
    rewardTypeTextValue: "Ruhm",
  };
  await prisma.task.create({
    data: {
      id: "task-open",
      title: "Offen",
      visibility: TaskVisibility.PUBLIC,
      ...reward,
    },
  });
  await prisma.task.create({
    data: {
      id: "task-secret",
      title: "Geheim",
      visibility: TaskVisibility.PERSONALIZED,
      assignments: { create: [{ citizenId: OWNER.id }] },
      ...reward,
    },
  });

  const manufacturer = await prisma.manufacturer.create({
    data: { name: "Hersteller" },
  });
  const series = await prisma.series.create({
    data: { name: "Serie", manufacturerId: manufacturer.id },
  });
  await prisma.variant.create({
    data: { id: "variant", name: "Variante", seriesId: series.id },
  });

  await prisma.flow.create({
    data: { id: "flow-secret", name: "Karriere", slug: "karriere" },
  });

  const document = createDashboardTemplateDocument(DashboardTemplateId.OnFoot);
  await prisma.gameMfdDashboard.create({
    data: {
      id: "dashboard-secret",
      name: "Dashboard",
      spacing: DashboardSpacing.Medium,
      document: document as unknown as Prisma.InputJsonObject,
      ...accessOwnerData(AccessItemKind.GameMfdDashboard, OWNER.id),
    },
  });
};

const ALL_IDS = [
  VIEWER.id,
  OWNER.id,
  "organization",
  "note-open",
  "note-secret",
  "wiki-secret",
  "event-open",
  "event-secret",
  "event-template-secret",
  "task-open",
  "task-secret",
  "role",
  "variant",
  "flow-secret",
];

const NOTE_OPEN_PERMISSION =
  "note;read;noteTypeId=note-type;classificationLevelId=level-open";

const VISIBLE_IDS: readonly {
  readonly name: string;
  readonly actor: () => Actor;
  readonly ids: readonly string[];
}[] = [
  { name: "no permission", actor: () => createActorWith([]), ids: [] },
  {
    name: "a role of a secret wiki page and a secret event",
    actor: () => createActorWith([], { roleIds: ["role"] }),
    ids: ["wiki-secret"],
  },
  {
    name: "citizen;read",
    actor: () => createActorWith(["citizen;read"]),
    ids: [VIEWER.id, OWNER.id],
  },
  {
    name: "organization;read",
    actor: () => createActorWith(["organization;read"]),
    ids: ["organization"],
  },
  {
    name: "a permission for some notes",
    actor: () => createActorWith(["citizen;read", NOTE_OPEN_PERMISSION]),
    ids: [VIEWER.id, OWNER.id, "note-open"],
  },
  {
    name: "a permission for notes without citizen;read",
    actor: () => createActorWith([NOTE_OPEN_PERMISSION]),
    ids: [],
  },
  {
    name: "a permission for redacted notes",
    actor: () =>
      createActorWith([
        "citizen;read",
        NOTE_OPEN_PERMISSION.replace(";read;", ";readRedacted;"),
      ]),
    ids: [VIEWER.id, OWNER.id],
  },
  {
    name: "event;read",
    actor: () => createActorWith(["event;read"]),
    ids: ["event-open", "variant"],
  },
  {
    name: "event;read and the role of the secret event",
    actor: () => createActorWith(["event;read"], { roleIds: ["role"] }),
    ids: ["event-open", "event-secret", "variant", "wiki-secret"],
  },
  {
    name: "task;read",
    actor: () => createActorWith(["task;read"]),
    ids: ["task-open"],
  },
  {
    name: "the owner of the items",
    actor: () =>
      createActorWith(["task;read", "event;read", "remoteControlProgram;use"], {
        userId: "owner",
        citizen: OWNER,
      }),
    ids: [
      "dashboard-secret",
      "event-open",
      "event-secret",
      "event-template-secret",
      "task-open",
      "task-secret",
      "variant",
    ],
  },
  {
    name: "otherRole;read",
    actor: () => createActorWith(["otherRole;read;roleId=role"]),
    ids: ["role"],
  },
  {
    name: "role;manage",
    actor: () => createActorWith(["role;manage"]),
    ids: ["role"],
  },
  {
    name: "an admin with admin mode off",
    actor: () => createActorWith(["task;read"], { admin: true }),
    ids: ["task-open"],
  },
  {
    name: "an admin with admin mode on",
    actor: () => createActorWith([], { adminMode: true }),
    ids: ALL_IDS,
  },
  {
    name: "an admin without a citizen with admin mode on",
    actor: () => createActorWith([], { adminMode: true, citizen: null }),
    ids: ALL_IDS,
  },
];

const EXACT_SEARCH = { query: "suche", match: SearchMatchKind.Exact };

beforeEach(async () => {
  await truncateAllTables();
  await createItems();
});

describe("findSearchHits", () => {
  test.each(VISIBLE_IDS)(
    "$name: finds only the visible items, also when the search engine gives all",
    async ({ actor, ids }) => {
      const strict = createSearchStack();
      const careless = createSearchStack({ ignoresScope: true });

      for (const { context } of [strict, careless]) {
        await synchronizeSearchIndex(context);
        const hits = await findSearchHits(context, actor(), EXACT_SEARCH);

        expect(hits.map(({ id }) => id).toSorted()).toEqual(
          ["wiki-open", ...ids].toSorted(),
        );
      }
    },
  );

  test("does not find an item that was deleted after the last run of the index job", async () => {
    const { context } = createSearchStack({ ignoresScope: true });
    await synchronizeSearchIndex(context);
    const deletedAt = TEST_NOW;
    await prisma.citizen.updateMany({ data: { deletedAt } });
    await prisma.wikiPage.updateMany({ data: { deletedAt } });
    await prisma.event.updateMany({ data: { deletedAt } });
    await prisma.eventTemplate.updateMany({ data: { deletedAt } });
    await prisma.task.updateMany({ data: { deletedAt } });
    await prisma.flow.updateMany({ data: { deletedAt } });

    const hits = await findSearchHits(
      context,
      createActorWith([], { adminMode: true }),
      EXACT_SEARCH,
    );

    // These types have no soft delete. A note goes with its citizen.
    expect(hits.map(({ id }) => id).toSorted()).toEqual([
      "organization",
      "role",
      "variant",
    ]);
  });

  test("gives the logo of an organization and the icons of wiki pages, roles and ship manufacturers", async () => {
    const { context } = createSearchStack();
    await synchronizeSearchIndex(context);
    await prisma.organization.update({
      where: { id: "organization" },
      data: { logo: "/media/logo.png" },
    });
    const icon = { id: "icon", mimeType: "image/png" };
    await prisma.upload.create({ data: { ...icon, fileName: "icon.png" } });
    await prisma.wikiPage.update({
      where: { id: "wiki-open" },
      data: { iconId: icon.id },
    });
    await prisma.role.update({
      where: { id: "role" },
      data: { iconId: icon.id },
    });
    await prisma.manufacturer.updateMany({ data: { imageId: icon.id } });

    const hits = await findLinkedSearchHits(
      context,
      createActorWith([
        "citizen;read",
        "organization;read",
        "role;manage",
        "ship;manage",
      ]),
      EXACT_SEARCH,
    );

    const picturesById = Object.fromEntries(
      hits.map(({ id, logoUrl, icon }) => [id, { logoUrl, icon }]),
    );
    expect(picturesById).toEqual({
      [VIEWER.id]: { logoUrl: null, icon: null },
      [OWNER.id]: { logoUrl: null, icon: null },
      organization: {
        logoUrl: "https://robertsspaceindustries.com/media/logo.png",
        icon: null,
      },
      "wiki-open": { logoUrl: null, icon },
      role: { logoUrl: null, icon },
      variant: { logoUrl: null, icon },
    });
  });

  test("gives no path without the permission for the page", async () => {
    const { context } = createSearchStack();
    await synchronizeSearchIndex(context);
    const actor = createActorWith(["otherRole;read;roleId=role"]);

    const search = {
      ...EXACT_SEARCH,
      types: [SearchContentType.Role],
    };
    expect(await findSearchHits(context, actor, search)).toMatchObject([
      { id: "role", path: null },
    ]);
    expect(await findLinkedSearchHits(context, actor, search)).toEqual([]);
  });

  test("finds the other types when one type fails", async () => {
    const { context } = createSearchStack();
    await synchronizeSearchIndex(context);
    vi.spyOn(prisma.organization, "findMany").mockRejectedValueOnce(
      new Error("Timeout"),
    );

    const hits = await findSearchHits(
      context,
      createActorWith(["citizen;read", "organization;read"]),
      EXACT_SEARCH,
    );

    expect(hits.map(({ id }) => id).toSorted()).toEqual([
      OWNER.id,
      VIEWER.id,
      "wiki-open",
    ]);
  });
});

test.each([
  { name: "citizen;read", permissionStrings: ["citizen;read"], kinds: [] },
  {
    name: "discord-id;read",
    permissionStrings: ["citizen;read", "discord-id;read"],
    kinds: [RestrictedKeywordKind.DiscordId],
  },
  {
    name: "teamspeak-id;read",
    permissionStrings: ["citizen;read", "teamspeak-id;read"],
    kinds: [RestrictedKeywordKind.TeamspeakId],
  },
])(
  "with $name, a search uses only the restricted keywords that the actor can read",
  async ({ permissionStrings, kinds }) => {
    const { context, requests } = createSearchStack();

    await findSearchHits(
      context,
      createActorWith(permissionStrings),
      EXACT_SEARCH,
    );

    expect(requests.map(({ scope }) => scope.restrictedKeywordKinds)).toEqual([
      kinds,
    ]);
  },
);

describe("findSearchResults", () => {
  test("gives only the items whose page the actor can open, with the profiles", async () => {
    const { context } = createSearchStack({ ignoresScope: true });
    await synchronizeSearchIndex(context);
    const actor = createActorWith([
      "citizen;read",
      NOTE_OPEN_PERMISSION,
      "otherRole;read;roleId=role",
    ]);

    const { hits } = await findSearchResults(context, actor, {
      query: "suche",
    });
    expect(
      hits.map(({ id, profile }) => [id, profile?.type ?? null]).toSorted(),
    ).toEqual([
      ["note-open", null],
      [OWNER.id, SearchContentType.Citizen],
      [VIEWER.id, SearchContentType.Citizen],
      ["wiki-open", null],
    ]);

    const ofTwoTypes = await findSearchResults(context, actor, {
      query: "suche",
      types: [SearchContentType.Note, SearchContentType.WikiPage],
    });
    expect(ofTwoTypes.hits.map(({ id }) => id).toSorted()).toEqual([
      "note-open",
      "wiki-open",
    ]);
  });

  test("gives each item on one page, and the first page for an unknown cursor", async () => {
    await prisma.organization.createMany({
      data: Array.from({ length: 59 }, (_, index) => ({
        name: `Orga ${index}`,
        spectrumId: `ORGA${index}`,
      })),
    });
    const { context } = createSearchStack();
    await synchronizeSearchIndex(context);
    const findPage = (cursor?: string | null) =>
      findSearchResults(context, createActorWith(["organization;read"]), {
        query: "suche",
        types: [SearchContentType.Organization],
        cursor,
      });

    const firstPage = await findPage();
    const secondPage = await findPage(firstPage.nextCursor);
    const lastPage = await findPage(secondPage.nextCursor);
    const pages = [firstPage, secondPage, lastPage];

    expect(pages.map(({ hits }) => hits.length)).toEqual([25, 25, 10]);
    expect(
      new Set(pages.flatMap(({ hits }) => hits.map(({ id }) => id))).size,
    ).toBe(60);
    expect(
      pages.map(({ totalCount, precedingCount }) => [
        totalCount,
        precedingCount,
      ]),
    ).toEqual([
      [60, 0],
      [60, 25],
      [60, 50],
    ]);
    expect(firstPage.previousCursor).toBeNull();
    expect(lastPage.nextCursor).toBeNull();
    expect(await findPage(lastPage.previousCursor)).toEqual(secondPage);

    for (const cursor of ["0", "-1", "1.5", "abc", "999999"])
      expect(await findPage(cursor)).toEqual(firstPage);

    // The index can get smaller while a page is open
    expect(await findPage("9")).toMatchObject({
      hits: [],
      previousCursor: "3",
      nextCursor: null,
    });
  });
});

test("a search finds current or outdated items, without an overlap and also when the index is older", async () => {
  const { context } = createSearchStack({ ignoresScope: true });
  const actor = createActorWith(["event;read", "task;read"]);
  const types = [
    SearchContentType.Event,
    SearchContentType.Task,
    SearchContentType.WikiPage,
  ];
  const createClosableTask = (id: string) =>
    prisma.task.create({
      data: {
        id,
        title: id,
        visibility: TaskVisibility.PUBLIC,
        rewardType: TaskRewardType.TEXT,
        rewardTypeTextValue: "Ruhm",
      },
    });
  for (const id of ["completed", "cancelled", "expired"])
    await createClosableTask(id);
  // Without an end, an event ends 4 hours after its start
  for (const [id, startedBeforeHours] of [
    ["event-running", 3],
    ["event-past", 5],
  ] as const)
    await prisma.event.create({
      data: {
        id,
        name: id,
        source: EventSource.APP,
        startTime: new Date(TEST_NOW.getTime() - startedBeforeHours * HOUR),
        ...eventAccessData({ ownerId: OWNER.id }),
      },
    });
  await synchronizeSearchIndex(context);

  const past = new Date(TEST_NOW.getTime() - HOUR);
  await Promise.all([
    prisma.task.update({
      where: { id: "completed" },
      data: { completedAt: past },
    }),
    prisma.task.update({
      where: { id: "cancelled" },
      data: { cancelledAt: past },
    }),
    prisma.task.update({ where: { id: "expired" }, data: { expiresAt: past } }),
  ]);

  const currentIds = ["event-open", "event-running", "task-open", "wiki-open"];
  const outdatedIds = ["event-past", "completed", "cancelled", "expired"];
  for (const { age, ids } of [
    { age: SearchContentAge.Current, ids: currentIds },
    { age: SearchContentAge.Outdated, ids: outdatedIds },
    { age: undefined, ids: [...currentIds, ...outdatedIds] },
  ]) {
    const { hits: results } = await findSearchResults(context, actor, {
      query: "suche",
      types,
      age,
    });
    expect(results.map(({ id }) => id).toSorted()).toEqual(ids.toSorted());

    for (const match of Object.values(SearchMatchKind)) {
      const hits = await findLinkedSearchHits(context, actor, {
        query: "suche",
        match,
        types,
        age,
      });
      expect(hits.map(({ id }) => id).toSorted()).toEqual(ids.toSorted());
    }
  }

  await prisma.task.update({
    where: { id: "task-open" },
    data: { completedAt: past },
  });
  const listTypes = async (age?: SearchContentAge) =>
    (await listSearchContentTypes(context, actor, { age })).map(
      ({ type }) => type,
    );
  expect(await listTypes(SearchContentAge.Current)).not.toContain(
    SearchContentType.Task,
  );
  expect(await listTypes()).toContain(SearchContentType.Task);
  expect((await listTypes(SearchContentAge.Outdated)).toSorted()).toEqual([
    SearchContentType.Event,
    SearchContentType.Task,
  ]);
});

test("listSearchContentTypes gives only the types in which the actor finds something", async () => {
  const { context } = createSearchStack();
  const listTypes = async (actor: Actor) =>
    (
      await listSearchContentTypes(context, actor, {
        age: SearchContentAge.Current,
      })
    ).map(({ type }) => type);

  expect(await listTypes(createActorWith([]))).toEqual([
    SearchContentType.WikiPage,
  ]);
  // The actor sees the role, but cannot open its page
  expect(
    await listTypes(
      createActorWith([
        "citizen;read",
        "event;read",
        "otherRole;read;roleId=role",
      ]),
    ),
  ).toEqual([
    SearchContentType.Citizen,
    SearchContentType.WikiPage,
    SearchContentType.Event,
  ]);
});

describe("searchContent", () => {
  test("searches by meaning only in the types with texts, and gives an item one time", async () => {
    const { context, requests } = createSearchStack();
    await synchronizeSearchIndex(context);

    const { hits } = await searchContent(
      context,
      createActorWith(["citizen;read"]),
      { query: "suche", limit: 10 },
    );

    expect(requests.map(({ scope }) => scope)).toEqual(
      expect.arrayContaining([
        {
          types: [SearchContentType.Citizen],
          ids: ["wiki-open"],
          restrictedKeywordKinds: [],
        },
        { types: [], ids: ["wiki-open"], restrictedKeywordKinds: [] },
      ]),
    );
    expect(hits.filter(({ id }) => id === "wiki-open")).toMatchObject([
      { match: SearchMatchKind.Exact },
    ]);
  });
});

test("searchContent gives the exact hits when the search by meaning fails", async () => {
  const { context } = createSearchStack({ failsByMeaning: true });
  await synchronizeSearchIndex(context);

  const { hits } = await searchContent(context, createActorWith([]), {
    query: "suche",
    limit: 10,
  });

  expect(hits).toMatchObject([
    { id: "wiki-open", match: SearchMatchKind.Exact },
  ]);
});

describe("the search of one app", () => {
  test("the Spynet search finds each type of the Spynet and nothing else", async () => {
    const { context } = createSearchStack({ ignoresScope: true });
    await synchronizeSearchIndex(context);
    const actor = createActorWith([
      "citizen;read",
      "organization;read",
      "event;read",
      NOTE_OPEN_PERMISSION,
    ]);

    const hits = await findSpynetSearchHits(context, actor, EXACT_SEARCH);

    expect(
      hits.map(({ id, profile }) => [id, profile?.type ?? null]).toSorted(),
    ).toEqual([
      ["note-open", null],
      ["organization", SearchContentType.Organization],
      [OWNER.id, SearchContentType.Citizen],
      [VIEWER.id, SearchContentType.Citizen],
    ]);

    const findOfType = async (type: SearchContentType) =>
      (
        await findSpynetSearchHits(context, actor, {
          ...EXACT_SEARCH,
          types: [type],
        })
      ).map(({ id }) => id);
    expect(await findOfType(SearchContentType.Organization)).toEqual([
      "organization",
    ]);
    expect(await findOfType(SearchContentType.Event)).toEqual([]);
  });

  test("the search for citizens and organizations refuses an actor without a permission", async () => {
    const { context } = createSearchStack();
    const search = (actor: Actor, include: SpynetSearchInclude) =>
      searchCitizensAndOrganizations(context, actor, {
        query: "suche",
        include,
        limit: 10,
      });
    await synchronizeSearchIndex(context);
    const actor = createActorWith(["organization;read"]);

    expect(await search(actor, SpynetSearchInclude.All)).toEqual({
      hits: [
        {
          type: SearchContentType.Organization,
          id: "organization",
          name: "Orga",
          spectrum_id: "ORGA",
        },
      ],
    });
    await expect(search(actor, SpynetSearchInclude.Citizens)).rejects.toThrow(
      ForbiddenError,
    );
  });

  test("the wiki search finds only the pages and the tags of its scope", async () => {
    await prisma.wikiPage.update({
      where: { id: "briefing" },
      data: {
        visibility: WikiPageVisibility.RESTRICTED,
        accessGrants: {
          create: [
            {
              granteeKind: AccessGrantGranteeKind.event_viewers,
              level: AccessGrantLevel.view,
            },
          ],
        },
      },
    });
    await prisma.wikiTag.createMany({
      data: [
        { id: "tag-wiki", name: "100% Suche" },
        { id: "tag-briefing", name: "Suche", eventId: "event-open" },
      ],
    });
    const { context } = createSearchStack({ ignoresScope: true });
    await synchronizeSearchIndex(context);
    const search = async (query: string, target: WikiScopeTarget) => {
      const { pages, tags } = await findWikiSearchResults(
        context,
        createActorWith(["event;read"]),
        { query, match: SearchMatchKind.Exact, target },
      );

      return [...pages, ...tags].map(({ id }) => id);
    };
    const wiki = { kind: WikiScopeKind.Wiki } as const;

    expect(await search("suche", wiki)).toEqual(["wiki-open", "tag-wiki"]);
    // Not a wildcard: it does not find all tags
    expect(await search("0% suche", wiki)).toEqual(["wiki-open", "tag-wiki"]);
    expect(await search("1%0 suche", wiki)).toEqual(["wiki-open"]);
    expect(
      await search("suche", {
        kind: WikiScopeKind.Briefing,
        container: toEventContainer("event-open"),
      }),
    ).toEqual(["briefing", "tag-briefing"]);
  });
});

test("each search leaves one record of the attempt, also when it fails", async () => {
  const attempts: unknown[] = [];
  const log = {
    info: (message: string, args?: LogArguments) => {
      if (message === "Search attempted") attempts.push(args);
    },
    warn: () => undefined,
    error: () => undefined,
  };
  const context = { ...createSearchStack().context, log };
  const actor = createActorWith(["citizen;read"]);
  const query = "suche";
  const types = [SearchContentType.Citizen];
  const wiki = { kind: WikiScopeKind.Wiki } as const;

  for (const match of Object.values(SearchMatchKind)) {
    await findLinkedSearchHits(context, actor, { query, match, types });
    await findSpynetSearchHits(context, actor, { query, match });
    await findWikiSearchResults(context, actor, { query, match, target: wiki });
  }
  for (const cursor of [null, "2"])
    await findSearchResults(context, actor, { query, cursor });
  await searchContent(context, actor, { query, limit: 10 });
  await searchCitizensAndOrganizations(context, actor, {
    query,
    include: SpynetSearchInclude.All,
    limit: 10,
  });
  await searchWiki(context, actor, { query, limit: 10 });
  await expect(
    findSpynetSearchHits({ ...context, searchEngine: null }, actor, {
      ...EXACT_SEARCH,
      query: "fehler",
    }),
  ).rejects.toThrow(ConflictError);

  const attempt = {
    query,
    types: null,
    age: null,
    userId: actor.userId,
    citizenId: VIEWER.id,
    citizenHandle: VIEWER.handle,
  };
  expect(attempts).toEqual([
    { ...attempt, place: SearchPlace.CommandMenu, types: "citizen" },
    { ...attempt, place: SearchPlace.Spynet },
    { ...attempt, place: SearchPlace.Wiki },
    { ...attempt, place: SearchPlace.ResultsPage },
    { ...attempt, place: SearchPlace.Mcp },
    { ...attempt, place: SearchPlace.Mcp },
    { ...attempt, place: SearchPlace.Mcp },
    { ...attempt, place: SearchPlace.Spynet, query: "fehler" },
  ]);
});

describe("synchronizeSearchIndex", () => {
  test("sends the current and the earlier confirmed values of a citizen", async () => {
    await prisma.citizen.update({
      where: { id: OWNER.id },
      data: {
        communityMoniker: "moniker-new",
        spectrumId: "spectrum",
        discordId: "discord-new",
        teamspeakId: "teamspeak-new",
      },
    });
    const confirmed = {
      confirmed: ConfirmationStatus.CONFIRMED,
      confirmedAt: TEST_NOW,
    };
    await prisma.citizenLog.createMany({
      data: [
        { type: "handle", content: "handle-old", ...confirmed },
        { type: "handle", content: OWNER.handle, ...confirmed },
        { type: "handle", content: "handle-unconfirmed" },
        {
          type: "handle",
          content: "handle-false",
          confirmed: ConfirmationStatus.FALSE_REPORT,
          confirmedAt: TEST_NOW,
        },
        { type: "community-moniker", content: "moniker-old", ...confirmed },
        { type: "discord-id", content: "discord-old", ...confirmed },
        { type: "discord-id", content: "discord-new", ...confirmed },
        { type: "discord-id", content: "discord-unconfirmed" },
        { type: "teamspeak-id", content: "teamspeak-old", ...confirmed },
      ].map((log) => ({ ...log, citizenId: OWNER.id })),
    });
    const synchronize = vi.fn(async (_contents: readonly SearchContent[]) => ({
      updatedCount: 0,
      deletedCount: 0,
    }));
    const { context } = createTestApplicationContext({
      searchIndex: {
        getState: async () => ({ busySince: null, recentErrorCodes: [] }),
        synchronize,
      },
    });

    await synchronizeSearchIndex(context);

    const content = synchronize.mock.calls[0]?.[0].find(
      ({ id }) => id === OWNER.id,
    );
    expect(content?.keywords.toSorted()).toEqual([
      "handle-old",
      "moniker-new",
      "moniker-old",
      OWNER.handle,
      "spectrum",
    ]);
    expect(content?.restrictedKeywords).toEqual({
      [RestrictedKeywordKind.DiscordId]: ["discord-new", "discord-old"],
      [RestrictedKeywordKind.TeamspeakId]: ["teamspeak-new", "teamspeak-old"],
    });
  });

  test("sends each type of content", async () => {
    const synchronize = vi.fn(async (contents: readonly SearchContent[]) => ({
      updatedCount: contents.length,
      deletedCount: 0,
    }));
    const { context } = createTestApplicationContext({
      searchIndex: {
        getState: async () => ({ busySince: null, recentErrorCodes: [] }),
        synchronize,
      },
    });

    await synchronizeSearchIndex(context);

    const contents = synchronize.mock.calls[0]?.[0] ?? [];
    expect(new Set(contents.map(({ type }) => type))).toEqual(
      new Set([...GLOBAL_SEARCH_CONTENT_TYPES, SearchContentType.BriefingPage]),
    );
    expect(contents.every(({ path }) => path.startsWith("/app/"))).toBe(true);
  });

  test("waits while the search index is busy, and fails when it stays busy", async () => {
    const synchronize = vi.fn();
    const synchronizeBusyIndex = (busyMilliseconds: number) =>
      synchronizeSearchIndex(
        createTestApplicationContext({
          searchIndex: {
            getState: async () => ({
              busySince: new Date(TEST_NOW.getTime() - busyMilliseconds),
              recentErrorCodes: [],
            }),
            synchronize,
          },
        }).context,
      );

    expect(await synchronizeBusyIndex(HOUR / 2)).toMatchObject({
      synchronized: false,
    });
    await expect(synchronizeBusyIndex(2 * HOUR)).rejects.toThrow();
    expect(synchronize).not.toHaveBeenCalled();
  });

  test("a note has the handles of the mentioned citizens", async () => {
    await prisma.citizen.update({
      where: { id: OWNER.id },
      data: { spectrumId: "12345" },
    });
    await prisma.citizenLog.update({
      where: { id: "note-open" },
      data: { content: "Fliegt mit @citizen:12345 und @citizen:99999." },
    });
    const synchronize = vi.fn(async (contents: readonly SearchContent[]) => ({
      updatedCount: contents.length,
      deletedCount: 0,
    }));
    const { context } = createTestApplicationContext({
      searchIndex: {
        getState: async () => ({ busySince: null, recentErrorCodes: [] }),
        synchronize,
      },
    });

    await synchronizeSearchIndex(context);

    expect(
      synchronize.mock.calls[0]?.[0].find(({ id }) => id === "note-open")?.body,
    ).toBe(`Fliegt mit ${OWNER.handle} und @citizen:99999.`);
  });
});
