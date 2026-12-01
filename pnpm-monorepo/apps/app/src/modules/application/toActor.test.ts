import { UserRole } from "@sam-monorepo/database/browser";
import type { Session } from "next-auth";
import { cookies } from "next/headers";
import { beforeEach, expect, test, vi } from "vitest";
import {
  ADMIN_MODE_COOKIE,
  ADMIN_MODE_COOKIE_VALUE,
} from "../auth/utils/adminCookies";
import { toActor } from "./toActor";

vi.mock("next/headers", () => ({ cookies: vi.fn() }));

// The session carries the effective roles, thus a query fails the test
vi.mock("@sam-monorepo/database", () => ({
  prisma: new Proxy(
    {},
    {
      get: () => {
        throw new Error("toActor() must not query the database");
      },
    },
  ),
}));

/** The session callback gives the citizen of an assumed user */
const createSession = (
  roleIds: string[],
  assumedByAdminId: string | null,
): Session => ({
  expires: "2026-12-31T00:00:00.000Z",
  user: { id: "user", role: UserRole.ADMIN, emailVerified: null },
  discordId: null,
  discordTwoFactorEnabled: null,
  givenPermissionSets: [],
  entity: {
    id: "citizen",
    handle: "citizen",
    hasBirthdayToday: false,
    roleAssignments: [],
    roleIds,
  },
  assumedByAdminId,
});

beforeEach(() => {
  vi.mocked(cookies).mockResolvedValue({
    get: (name: string) =>
      name === ADMIN_MODE_COOKIE
        ? { name, value: ADMIN_MODE_COOKIE_VALUE }
        : undefined,
  } as unknown as Awaited<ReturnType<typeof cookies>>);
});

test.each([
  {
    name: "the own session",
    roleIds: ["member", "inherited-role"],
    assumedByAdminId: null,
    adminMode: true,
  },
  {
    name: "the session of an assumed user",
    roleIds: ["role-of-the-assumed-user"],
    assumedByAdminId: "admin",
    adminMode: false,
  },
])(
  "takes the effective roles of $name without a query",
  async ({ roleIds, assumedByAdminId, adminMode }) => {
    const actor = await toActor(createSession(roleIds, assumedByAdminId));

    expect(actor.roleIds).toEqual(new Set(roleIds));
    expect(actor.adminMode).toBe(adminMode);
    expect(actor.assumedByAdminId).toBe(assumedByAdminId);
  },
);
