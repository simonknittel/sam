import { prisma } from "@sam-monorepo/database";
import {
  ROLE_TAG_ASSIGNMENT_CHANGES_MAXIMUM,
  ROLE_TAG_DESCRIPTION_MAXIMUM_LENGTH,
  ROLE_TAG_NAME_MAXIMUM_LENGTH,
} from "@sam-monorepo/domain";
import { beforeEach, expect, test } from "vitest";
import {
  createTestActor,
  createTestApplicationContext,
} from "../../test/applicationContext.js";
import { truncateAllTables } from "../../test/database.js";
import { ForbiddenError } from "../errors.js";
import { assignRoleTagImage } from "../uploads/assignResourceImage.js";
import { UploadErrorMessage } from "../uploads/uploadErrors.js";
import { createRoleTag, createRoleTagInputSchema } from "./createRoleTag.js";
import { deleteRoleTag } from "./deleteRoleTag.js";
import { updateRole, updateRoleInputSchema } from "./updateRole.js";
import { updateRoleTag, updateRoleTagInputSchema } from "./updateRoleTag.js";

/** A user with `role;manage` who sees all roles */
const createManager = async () => {
  const citizen = await prisma.citizen.create({ data: { handle: "manager" } });

  return createTestActor({
    userId: "manager",
    citizen: { id: citizen.id, handle: citizen.handle },
    permissionStrings: ["role;manage", "otherRole;read;roleId=*"],
  });
};

const createRole = (name: string) => prisma.role.create({ data: { name } });

const createTag = (name: string, roles: readonly { id: string }[] = []) =>
  prisma.roleTag.create({
    data: {
      name,
      roles: { create: roles.map((role) => ({ roleId: role.id })) },
    },
  });

/** All links as "role:tag", sorted */
const readLinks = async () => {
  const assignments = await prisma.roleTagAssignment.findMany({
    select: {
      role: { select: { name: true } },
      tag: { select: { name: true } },
    },
  });

  return assignments
    .map(({ role, tag }) => `${role.name}:${tag.name}`)
    .toSorted();
};

beforeEach(async () => {
  await truncateAllTables();
});

test("the tag writes require role;manage, and a manager cannot set an upload of a different citizen as the icon", async () => {
  const pilot = await createRole("Pilot");
  const flight = await createTag("Flight");
  const reader = await prisma.citizen.create({ data: { handle: "reader" } });
  const actor = createTestActor({
    userId: "reader",
    citizen: { id: reader.id, handle: reader.handle },
    permissionStrings: ["otherRole;read;roleId=*"],
  });
  const { context, auditEvents } = createTestApplicationContext();
  const upload = await prisma.upload.create({
    data: {
      fileName: "icon.png",
      mimeType: "image/png",
      createdById: reader.id,
    },
  });

  const writes = [
    () =>
      createRoleTag(
        context,
        actor,
        createRoleTagInputSchema.parse({ name: "Crew" }),
      ),
    () =>
      updateRoleTag(
        context,
        actor,
        updateRoleTagInputSchema.parse({
          tag_id: flight.id,
          add_role_ids: [pilot.id],
        }),
      ),
    () => deleteRoleTag(context, actor, { tag_id: flight.id }),
    () =>
      updateRole(
        context,
        actor,
        updateRoleInputSchema.parse({
          role_id: pilot.id,
          add_tag_ids: [flight.id],
        }),
      ),
    () =>
      assignRoleTagImage(context, actor, {
        tag_id: flight.id,
        upload_id: upload.id,
      }),
  ];
  for (const write of writes)
    await expect(write()).rejects.toThrow(ForbiddenError);
  const manager = await createManager();
  await expect(
    assignRoleTagImage(context, manager, {
      tag_id: flight.id,
      upload_id: upload.id,
    }),
  ).rejects.toThrow(new ForbiddenError(UploadErrorMessage.NotOwnUpload));

  expect(await readLinks()).toEqual([]);
  expect(
    await prisma.roleTag.findMany({ select: { name: true, iconId: true } }),
  ).toEqual([{ name: "Flight", iconId: null }]);
  expect(auditEvents).toEqual([]);
});

test("the input schemas limit the names, the descriptions and the id lists", () => {
  const tooManyIds = Array.from(
    { length: ROLE_TAG_ASSIGNMENT_CHANGES_MAXIMUM + 1 },
    (_, index) => `role${index}`,
  );

  expect(
    createRoleTagInputSchema.parse({
      name: ` ${"a".repeat(ROLE_TAG_NAME_MAXIMUM_LENGTH)} `,
    }).name,
  ).toHaveLength(ROLE_TAG_NAME_MAXIMUM_LENGTH);
  for (const input of [
    { name: "a".repeat(ROLE_TAG_NAME_MAXIMUM_LENGTH + 1) },
    { name: "   " },
    {
      name: "Crew",
      description: "a".repeat(ROLE_TAG_DESCRIPTION_MAXIMUM_LENGTH + 1),
    },
    { name: "Crew", role_ids: tooManyIds },
  ])
    expect(createRoleTagInputSchema.safeParse(input).success).toBe(false);

  expect(
    updateRoleTagInputSchema.safeParse({
      tag_id: "tag",
      remove_role_ids: tooManyIds,
    }).success,
  ).toBe(false);
  for (const tagIds of [
    { add_tag_ids: tooManyIds },
    { remove_tag_ids: tooManyIds },
  ])
    expect(
      updateRoleInputSchema.safeParse({ role_id: "role", ...tagIds }).success,
    ).toBe(false);
});
