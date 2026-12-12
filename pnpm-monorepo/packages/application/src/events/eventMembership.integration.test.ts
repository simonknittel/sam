import { prisma } from "@sam-monorepo/database";
import { EventSource } from "@sam-monorepo/database/client";
import {
  AccessGranteeKind,
  AccessItemKind,
  AccessLevel,
  EventMembershipSet,
  type AccessGrant,
} from "@sam-monorepo/domain";
import { beforeAll, describe, expect, test } from "vitest";
import { createTestActor, TEST_NOW } from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { toAccessGrantCreateData } from "../access/accessGrantRows.js";
import type { Actor } from "../actor.js";
import {
  buildEventMembershipWhere,
  EVENT_MEMBERSHIP_SELECT,
  isInEventSet,
  loadEventParticipation,
  toEventMemberIdentity,
  WITH_EVENT_MANAGE_PERMISSION,
  WITHOUT_EVENT_MANAGE_PERMISSION,
} from "./eventMembership.js";

/**
 * The check of one event (`isInEventSet()`) and the filter of the lists
 * (`buildEventMembershipWhere()`) come from the same rules, thus they must
 * agree on each event and each actor.
 */

const ACTOR_NAMES = [
  "owner",
  "citizenManager",
  "roleManager",
  "citizenViewer",
  "roleViewer",
  "participant",
  "discordParticipant",
  "stranger",
  "eventManager",
] as const;

type ActorName = (typeof ACTOR_NAMES)[number];

let actors: Record<ActorName, Actor>;
let eventIds: string[];

const DISCORD_USER_ID = "discord-user";

const createEvent = async (
  name: string,
  {
    ownerId = null,
    grants = [],
    deletedAt = null,
  }: {
    readonly ownerId?: string | null;
    readonly grants?: readonly AccessGrant[];
    readonly deletedAt?: Date | null;
  },
) => {
  const event = await prisma.event.create({
    data: {
      source: EventSource.APP,
      name,
      startTime: TEST_NOW,
      ownerId,
      deletedAt,
    },
    select: { id: true },
  });
  await prisma.accessGrant.createMany({
    data: grants.map((grant) =>
      toAccessGrantCreateData(
        { kind: AccessItemKind.Event, id: event.id },
        grant,
        null,
      ),
    ),
  });

  return event.id;
};

beforeAll(async () => {
  await truncateAllTables();

  const citizens = Object.fromEntries(
    await Promise.all(
      ACTOR_NAMES.map(
        async (name) =>
          [
            name,
            await prisma.citizen.create({
              data: { handle: name },
              select: { id: true, handle: true },
            }),
          ] as const,
      ),
    ),
  ) as Record<ActorName, { id: string; handle: string }>;
  const [managerRole, viewerRole] = await Promise.all([
    prisma.role.create({ data: { name: "Leitung" } }),
    prisma.role.create({ data: { name: "Mitglied" } }),
  ]);

  const citizenGrant = (
    citizenName: ActorName,
    level: AccessLevel,
  ): AccessGrant => ({
    grantee: {
      kind: AccessGranteeKind.Citizen,
      citizenId: citizens[citizenName].id,
    },
    level,
  });
  const managerGrants: AccessGrant[] = [
    citizenGrant("citizenManager", AccessLevel.Manage),
    {
      grantee: { kind: AccessGranteeKind.Role, roleId: managerRole.id },
      level: AccessLevel.Manage,
    },
  ];
  const viewerGrants: AccessGrant[] = [
    citizenGrant("citizenViewer", AccessLevel.View),
    {
      grantee: { kind: AccessGranteeKind.Role, roleId: viewerRole.id },
      level: AccessLevel.View,
    },
  ];
  const everyoneGrant: AccessGrant = {
    grantee: { kind: AccessGranteeKind.Everyone },
    level: AccessLevel.View,
  };
  const ownerId = citizens.owner.id;

  const restrictedId = await createEvent("restricted", {
    ownerId,
    grants: [...managerGrants, ...viewerGrants],
  });
  eventIds = [
    restrictedId,
    await createEvent("public", { ownerId, grants: [everyoneGrant] }),
    await createEvent("without owner", { grants: viewerGrants }),
    await createEvent("without grants", { ownerId }),
    await createEvent("deleted", {
      ownerId,
      grants: [everyoneGrant, ...managerGrants],
      deletedAt: TEST_NOW,
    }),
  ];

  await prisma.eventParticipant.createMany({
    data: [
      {
        eventId: restrictedId,
        source: EventSource.APP,
        citizenId: citizens.participant.id,
      },
      /** A Discord RSVP before the sync found the citizen */
      {
        eventId: restrictedId,
        source: EventSource.DISCORD,
        discordUserId: DISCORD_USER_ID,
      },
      /** A cancelled participation does not count */
      {
        eventId: restrictedId,
        source: EventSource.APP,
        citizenId: citizens.stranger.id,
        cancelledAt: TEST_NOW,
      },
    ],
  });

  const actorOf = (
    name: ActorName,
    {
      roleIds = [],
      permissionStrings = ["event;read"],
      discordUserId = null,
    }: {
      readonly roleIds?: string[];
      readonly permissionStrings?: string[];
      readonly discordUserId?: string | null;
    } = {},
  ) =>
    createTestActor({
      userId: name,
      citizen: citizens[name],
      roleIds,
      permissionStrings,
      discordUserId,
    });

  actors = {
    owner: actorOf("owner"),
    citizenManager: actorOf("citizenManager"),
    roleManager: actorOf("roleManager", { roleIds: [managerRole.id] }),
    citizenViewer: actorOf("citizenViewer"),
    roleViewer: actorOf("roleViewer", { roleIds: [viewerRole.id] }),
    participant: actorOf("participant"),
    discordParticipant: actorOf("discordParticipant", {
      discordUserId: DISCORD_USER_ID,
    }),
    stranger: actorOf("stranger"),
    eventManager: actorOf("eventManager", {
      permissionStrings: ["event;read", "event;manage"],
    }),
  };
});

const SETS = [
  EventMembershipSet.Owner,
  EventMembershipSet.Managers,
  EventMembershipSet.Participants,
  EventMembershipSet.Viewers,
];

const findCheckedEventIds = async (
  actor: Actor,
  set: EventMembershipSet,
  options: typeof WITH_EVENT_MANAGE_PERMISSION,
) => {
  const identity = toEventMemberIdentity(actor);
  const events = await prisma.event.findMany({
    where: { id: { in: eventIds } },
    select: { id: true, ...EVENT_MEMBERSHIP_SELECT },
  });
  const checked = await Promise.all(
    events.map(async (event) =>
      isInEventSet(set, event, identity, {
        options,
        participation: await loadEventParticipation(
          { prisma },
          event.id,
          identity,
        ),
      })
        ? [event.id]
        : [],
    ),
  );

  return checked.flat().toSorted();
};

const findFilteredEventIds = async (
  actor: Actor,
  set: EventMembershipSet,
  options: typeof WITH_EVENT_MANAGE_PERMISSION,
) => {
  const events = await prisma.event.findMany({
    where: {
      AND: [
        { id: { in: eventIds } },
        buildEventMembershipWhere([set], toEventMemberIdentity(actor), options),
      ],
    },
    select: { id: true },
  });

  return events.map(({ id }) => id).toSorted();
};

describe("the check and the filter of the event sets", () => {
  for (const [optionsName, options] of [
    ["with event;manage", WITH_EVENT_MANAGE_PERMISSION],
    ["without event;manage", WITHOUT_EVENT_MANAGE_PERMISSION],
  ] as const)
    for (const set of SETS)
      test(`agree on the set ${set} ${optionsName}`, async () => {
        for (const name of ACTOR_NAMES) {
          const actor = actors[name];
          const checked = await findCheckedEventIds(actor, set, options);
          const filtered = await findFilteredEventIds(actor, set, options);

          expect({ name, ids: filtered }).toEqual({ name, ids: checked });
        }
      });

  test("give the expected members of the restricted event", async () => {
    const restrictedId = eventIds[0]!;
    const membersOf = async (set: EventMembershipSet) => {
      const members: ActorName[] = [];
      for (const name of ACTOR_NAMES)
        if (
          (
            await findCheckedEventIds(
              actors[name],
              set,
              WITH_EVENT_MANAGE_PERMISSION,
            )
          ).includes(restrictedId)
        )
          members.push(name);

      return members;
    };

    expect(await membersOf(EventMembershipSet.Owner)).toEqual(["owner"]);
    expect(await membersOf(EventMembershipSet.Managers)).toEqual([
      "owner",
      "citizenManager",
      "roleManager",
      "eventManager",
    ]);
    expect(await membersOf(EventMembershipSet.Participants)).toEqual([
      "participant",
      "discordParticipant",
    ]);
    expect(await membersOf(EventMembershipSet.Viewers)).toEqual([
      "owner",
      "citizenManager",
      "roleManager",
      "citizenViewer",
      "roleViewer",
      "eventManager",
    ]);
  });
});
