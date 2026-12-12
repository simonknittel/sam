import { prisma } from "@sam-monorepo/database";
import { ConfirmationValue } from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { confirmCitizenLog } from "../spynet/confirmCitizenLog.js";
import { OpenDecisionKind } from "./openDecision.js";
import {
  countOpenDecisions,
  listOpenDecisions,
} from "./openDecisionSources.js";

beforeEach(async () => {
  await truncateAllTables();
});

test("a confirmer sees the identity reports of the types that the confirmer can confirm, until the decision", async () => {
  const [reported, deleted, confirmerUser] = await Promise.all([
    prisma.citizen.create({ data: { handle: "reported" } }),
    prisma.citizen.create({ data: { handle: "deleted", deletedAt: TEST_NOW } }),
    // The decision names the user
    prisma.user.create({ data: {} }),
  ]);
  const logs = await prisma.citizenLog.createManyAndReturn({
    data: [
      { citizenId: reported.id, type: "handle", content: "new-handle" },
      // Without `discord-id;confirm`
      { citizenId: reported.id, type: "discord-id", content: "123" },
      // The logs of a deleted citizen are read only
      { citizenId: deleted.id, type: "handle", content: "old-handle" },
    ],
    select: { id: true, citizenId: true, type: true },
  });
  const handleLog = logs.find(
    (log) => log.citizenId === reported.id && log.type === "handle",
  );

  const { context } = createTestApplicationContext();
  const confirmerActor = createTestActor({
    userId: confirmerUser.id,
    permissionStrings: ["citizen;read", "handle;confirm"],
  });
  const kind = OpenDecisionKind.SpynetIdentityReport;

  expect(await countOpenDecisions(context, confirmerActor, kind)).toBe(1);
  expect(await listOpenDecisions(context, confirmerActor, kind)).toEqual([
    expect.objectContaining({
      kind,
      subjectId: reported.id,
      subjectName: "reported",
      count: 1,
    }),
  ]);

  // The profile needs `citizen;read`
  const withoutCitizenReadActor = createTestActor({
    userId: confirmerUser.id,
    permissionStrings: ["handle;confirm"],
  });
  expect(await countOpenDecisions(context, withoutCitizenReadActor, kind)).toBe(
    0,
  );
  expect(
    await listOpenDecisions(context, withoutCitizenReadActor, kind),
  ).toEqual([]);

  await confirmCitizenLog(context, confirmerActor, {
    log_id: handleLog!.id,
    confirmed: ConfirmationValue.Confirmed,
  });

  expect(await countOpenDecisions(context, confirmerActor, kind)).toBe(0);
  expect(await listOpenDecisions(context, confirmerActor, kind)).toEqual([]);
});
