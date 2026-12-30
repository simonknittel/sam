import { prisma } from "@sam-monorepo/database";
import { UserRole } from "@sam-monorepo/database/client";
import { beforeEach, expect, test } from "vitest";
import { createTestApplicationContext } from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { createCitizenActor } from "../../test/remoteControlProgram.js";
import { loadOAuthAccess, OAuthAccessRefusal } from "./oauthAccess.js";
import { OAuthResource } from "./resources.js";

beforeEach(truncateAllTables);

test("an admin cannot connect the desktop companion without remoteControlProgram;use", async () => {
  const { userId } = await createCitizenActor("admin", ["login;manage"]);
  await prisma.user.update({
    where: { id: userId },
    data: { role: UserRole.ADMIN, discordTwoFactorEnabled: true },
  });

  expect(
    await loadOAuthAccess(createTestApplicationContext().context, {
      userId,
      resource: OAuthResource.RemoteControlProgram,
    }),
  ).toEqual({ actor: null, refusal: OAuthAccessRefusal.PermissionMissing });
});
