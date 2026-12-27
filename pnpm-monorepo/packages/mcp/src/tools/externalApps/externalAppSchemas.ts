import type { Actor } from "@sam-monorepo/application";
import { AppTag, ExternalAppIcon } from "@sam-monorepo/domain";
import * as z from "zod";
import { citizenReferenceSchema } from "../../schemas.js";

export const canManageExternalApps = (actor: Actor) =>
  actor.authorize("externalApp", "manage");

const externalAppIframeOutputSchema = z.strictObject({
  allow: z.string().nullable(),
  sandbox: z.string().nullable(),
  token: z
    .strictObject({
      audience: z.string(),
      permission_resources: z.array(z.string()),
    })
    .nullable()
    .describe("Null: the app gets no token about its user."),
  pages: z.array(
    z.strictObject({
      slug: z.string().describe("Empty for the start page."),
      title: z.string(),
      url: z.string(),
      is_in_create_menu: z.boolean(),
    }),
  ),
});

export const externalAppOutputSchema = z.strictObject({
  id: z.string(),
  name: z.string(),
  slug: z.string(),
  url: z
    .string()
    .nullable()
    .describe("The page of the app in SAM. Null: nobody can open the app."),
  description: z.string().nullable(),
  icon: z.enum(ExternalAppIcon),
  tags: z.array(z.enum(AppTag)),
  is_featured: z.boolean(),
  is_published: z
    .boolean()
    .describe(
      "False: a draft, which only the team and the managers of the external apps can open.",
    ),
  team: z
    .array(citizenReferenceSchema)
    .describe("The citizens who are responsible for the app."),
  can_edit: z.boolean(),
  can_manage: z.boolean(),
  settings: z
    .strictObject({
      visibility: z.strictObject({
        everyone: z.boolean(),
        role_ids: z.array(z.string()),
        hidden_role_count: z
          .int()
          .describe("The roles with access that the user cannot see."),
      }),
      iframe: externalAppIframeOutputSchema
        .nullable()
        .describe("Null: the feature is off."),
    })
    .nullable()
    .describe("Null without can_edit."),
});
