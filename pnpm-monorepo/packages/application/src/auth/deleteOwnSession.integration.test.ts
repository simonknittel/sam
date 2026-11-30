import { prisma } from "@sam-monorepo/database";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
  TEST_NOW,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { NotFoundError, ValidationError } from "../errors.js";
import { deleteOwnSession } from "./deleteOwnSession.js";

const createUserWithSession = async (sessionToken: string) => {
  const { id: userId } = await prisma.user.create({ data: {} });
  const session = await prisma.session.create({
    data: { sessionToken, userId, expires: TEST_NOW },
  });

  return { userId, sessionId: session.id };
};

beforeEach(async () => {
  await truncateAllTables();
});

test("a user who sends the session id of a different user gets NotFoundError, and the session stays", async () => {
  const user = await createUserWithSession("token-of-the-user");
  const otherUser = await createUserWithSession("token-of-the-other-user");
  const { context, auditEvents } = createTestApplicationContext();

  await expect(
    deleteOwnSession(
      context,
      createTestActor({ userId: user.userId }),
      { session_id: otherUser.sessionId },
      { currentSessionId: user.sessionId },
    ),
  ).rejects.toBeInstanceOf(NotFoundError);

  expect(await prisma.session.count()).toBe(2);
  expect(auditEvents).toEqual([]);
});

test("a user who sends the id of the current session gets ValidationError, and the session stays", async () => {
  const user = await createUserWithSession("token-of-the-user");
  const { context, auditEvents } = createTestApplicationContext();

  await expect(
    deleteOwnSession(
      context,
      createTestActor({ userId: user.userId }),
      { session_id: user.sessionId },
      { currentSessionId: user.sessionId },
    ),
  ).rejects.toBeInstanceOf(ValidationError);

  expect(await prisma.session.count()).toBe(1);
  expect(auditEvents).toEqual([]);
});
