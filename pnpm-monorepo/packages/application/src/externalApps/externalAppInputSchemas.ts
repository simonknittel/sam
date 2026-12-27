import {
  AppTag,
  EXTERNAL_APP_ABOUT_PAGE_SLUG,
  EXTERNAL_APP_DESCRIPTION_MAXIMUM_LENGTH,
  EXTERNAL_APP_IFRAME_ATTRIBUTE_MAXIMUM_LENGTH,
  EXTERNAL_APP_MAXIMUM_PAGES,
  EXTERNAL_APP_NAME_MAXIMUM_LENGTH,
  EXTERNAL_APP_START_PAGE_SLUG,
  EXTERNAL_APP_TOKEN_AUDIENCE_MAXIMUM_LENGTH,
  EXTERNAL_APP_TOKEN_RESOURCES,
  EXTERNAL_APP_URL_MAXIMUM_LENGTH,
  ExternalAppIcon,
  SLUG_MAX_LENGTH,
  SLUG_PATTERN,
  isExternalAppTokenResource,
} from "@sam-monorepo/domain";
import * as z from "zod";

const nameSchema = z
  .string()
  .trim()
  .min(1)
  .max(EXTERNAL_APP_NAME_MAXIMUM_LENGTH);

const slugSchema = z.string().trim().max(SLUG_MAX_LENGTH).regex(SLUG_PATTERN);

const pageSchema = z.object({
  slug: z
    .union([z.literal(EXTERNAL_APP_START_PAGE_SLUG), slugSchema])
    .describe(
      "The last part of the path of the page. An empty text for the first page.",
    ),
  title: nameSchema.describe(
    "The title of the tab and of the entry in the menu Neu.",
  ),
  url: z
    // The normalized URL has a host also for an input like `https:/path`
    .url({ protocol: /^https$/, normalize: true })
    .max(EXTERNAL_APP_URL_MAXIMUM_LENGTH)
    .describe("The https URL that the iframe shows. Not a URL of SAM."),
  is_in_create_menu: z
    .boolean()
    .default(false)
    .describe("Whether the menu Neu of SAM shows the page."),
});

/**
 * The first page is the start page with the path of the app itself. The page
 * "Über diese App" of SAM has the path `about`.
 */
const pagesSchema = z
  .array(pageSchema)
  .min(1)
  .max(EXTERNAL_APP_MAXIMUM_PAGES)
  .superRefine((pages, refinementContext) => {
    const slugs = new Set<string>();

    for (const [index, { slug }] of pages.entries()) {
      const addIssue = (message: string) =>
        refinementContext.addIssue({
          code: "custom",
          path: [index, "slug"],
          message,
        });

      if ((index === 0) !== (slug === EXTERNAL_APP_START_PAGE_SLUG))
        addIssue("Only the first page has an empty slug");
      if (slug === EXTERNAL_APP_ABOUT_PAGE_SLUG)
        addIssue(`SAM uses the slug ${EXTERNAL_APP_ABOUT_PAGE_SLUG}`);
      if (slugs.has(slug)) addIssue("Each page has a different slug");
      slugs.add(slug);
    }
  })
  .describe(
    `The pages of the app in the order of their tabs, 1 to ${EXTERNAL_APP_MAXIMUM_PAGES}. The first page is the start page and has an empty slug. The other slugs are different, and none is ${EXTERNAL_APP_ABOUT_PAGE_SLUG}.`,
  );

const iframeAttributeSchema = z
  .string()
  .trim()
  .max(EXTERNAL_APP_IFRAME_ATTRIBUTE_MAXIMUM_LENGTH)
  .transform((text) => text || null);

const tokenSchema = z.object({
  audience: z
    .string()
    .trim()
    .min(1)
    .max(EXTERNAL_APP_TOKEN_AUDIENCE_MAXIMUM_LENGTH)
    .describe("The aud claim that the app expects, usually its origin."),
  permission_resources: z
    .array(
      z
        .string()
        .refine(
          isExternalAppTokenResource,
          "Not a resource of a permission string, see get_permission_catalog",
        ),
    )
    .max(EXTERNAL_APP_TOKEN_RESOURCES.length)
    .describe(
      "The resources whose permission strings of the user enter the token, for example event. The resource is the first part of a permission string of get_permission_catalog. An empty list gives no permissions.",
    ),
});

/** Null or an empty text removes the attribute or the token */
export const externalAppIframeInputSchema = z.object({
  allow: iframeAttributeSchema
    .nullish()
    .describe(
      "The attribute allow of the iframe, for example clipboard-write. Null or an empty text gives no attribute.",
    ),
  sandbox: iframeAttributeSchema
    .nullish()
    .describe(
      "The attribute sandbox of the iframe, for example allow-scripts allow-same-origin. Null or an empty text gives no sandbox.",
    ),
  token: tokenSchema
    .nullish()
    .describe(
      "The app gets a signed token with the identity and the selected permissions of each user who opens it. Only for an app that the organization controls. Null gives no token.",
    ),
  pages: pagesSchema.optional(),
});

export type ExternalAppIframeInput = z.output<
  typeof externalAppIframeInputSchema
>;

/** The fields of an app without their defaults, for the creation and the update */
export const externalAppFields = {
  name: nameSchema.describe(
    "Each external app has a different name, without regard to the case.",
  ),
  slug: slugSchema.describe(
    "The path of the app is /app/external/<slug>. Lowercase letters, digits and single dashes.",
  ),
  description: z
    .string()
    .trim()
    .max(EXTERNAL_APP_DESCRIPTION_MAXIMUM_LENGTH)
    .transform((text) => text || null)
    .nullable()
    .describe(
      "German plain text for the tile of the app. Null or an empty text gives no description.",
    ),
  icon: z.enum(ExternalAppIcon),
  tags: z
    .array(z.enum(AppTag))
    .max(Object.values(AppTag).length)
    .transform((tags) => [...new Set(tags)])
    .describe("The filters of the app overview that show the app."),
  is_featured: z
    .boolean()
    .describe("Whether the app is in the section Featured."),
  is_published: z
    .boolean()
    .describe(
      "False: a draft, which only the team and the managers of the external apps can open. True: the app overview shows it.",
    ),
};
