import { prisma } from "@sam-monorepo/database";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { ParticipantAttribute } from "../profitDistribution/participantAttributes.js";
import { updateCycleParticipants } from "../profitDistribution/updateCycleParticipants.js";
import { OpenDecisionKind } from "./openDecision.js";
import {
  countOpenDecisions,
  listOpenDecisions,
} from "./openDecisionSources.js";

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;
const LAST_WEEK = new Date(TEST_NOW.getTime() - 7 * DAY_IN_MILLISECONDS);
const NEXT_WEEK = new Date(TEST_NOW.getTime() + 7 * DAY_IN_MILLISECONDS);
const MANAGER_PERMISSIONS = [
  "profitDistributionCycle;read",
  "profitDistributionCycle;manage",
  "profitDistributionCycle;update",
];

beforeEach(async () => {
  await truncateAllTables();
});

test("a manager sees the accepted payouts of the cycles in the payout phase until the disbursement", async () => {
  const [manager, accepted, notAccepted, ceded] = await Promise.all(
    ["manager", "accepted", "not-accepted", "ceded"].map((handle) =>
      prisma.citizen.create({ data: { handle } }),
    ),
  );
  const cycle = await prisma.profitDistributionCycle.create({
    data: {
      title: "Q3",
      collectionEndsAt: LAST_WEEK,
      collectionEndedAt: LAST_WEEK,
      payoutStartedAt: LAST_WEEK,
      payoutEndsAt: NEXT_WEEK,
      participants: {
        create: [
          { citizenId: accepted!.id, acceptedAt: LAST_WEEK },
          { citizenId: notAccepted!.id },
          { citizenId: ceded!.id, cededAt: LAST_WEEK, acceptedAt: LAST_WEEK },
        ],
      },
    },
  });

  const { context } = createTestApplicationContext();
  const managerActor = createTestActor({
    userId: "manager-user",
    citizen: { id: manager!.id, handle: manager!.handle },
    permissionStrings: MANAGER_PERMISSIONS,
  });
  const kind = OpenDecisionKind.ProfitDistributionPayout;

  expect(await countOpenDecisions(context, managerActor, kind)).toBe(1);
  expect(await listOpenDecisions(context, managerActor, kind)).toEqual([
    expect.objectContaining({
      kind,
      subjectId: cycle.id,
      subjectName: "Q3",
      count: 1,
    }),
  ]);

  // The management page needs `profitDistributionCycle;manage`
  const withoutManageActor = createTestActor({
    userId: "manager-user",
    citizen: { id: manager!.id, handle: manager!.handle },
    permissionStrings: [
      "profitDistributionCycle;read",
      "profitDistributionCycle;update",
    ],
  });
  expect(await countOpenDecisions(context, withoutManageActor, kind)).toBe(0);
  expect(await listOpenDecisions(context, withoutManageActor, kind)).toEqual(
    [],
  );

  // The list holds all states that stay set
  await updateCycleParticipants(context, managerActor, {
    cycle_id: cycle.id,
    enabled_attributes: [
      { attribute: ParticipantAttribute.Accepted, citizen_id: accepted!.id },
      { attribute: ParticipantAttribute.Disbursed, citizen_id: accepted!.id },
      { attribute: ParticipantAttribute.Accepted, citizen_id: ceded!.id },
    ],
  });

  expect(await countOpenDecisions(context, managerActor, kind)).toBe(0);
  expect(await listOpenDecisions(context, managerActor, kind)).toEqual([]);
});
