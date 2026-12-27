import {
  getApplicationContext,
  isApplicationError,
  mapApplicationErrorToRouteResponse,
  toActor,
} from "@/modules/application";
import { requireAuthenticationApi } from "@/modules/auth/server";
import apiErrorHandler from "@/modules/common/utils/apiErrorHandler";
import { probeUploadImageDimensions } from "@/modules/common/utils/probeUploadImageDimensions";
import {
  EventUploadAttribute,
  ExternalAppUploadAttribute,
  ManufacturerUploadAttribute,
  RoleTagUploadAttribute,
  UploadTargetType,
  WikiPageUploadAttribute,
} from "@/modules/common/utils/uploadTarget";
import {
  getDiscordCoverImageWarning,
  getDiscordSyncWarning,
} from "@/modules/events/utils/discordPublishing";
import {
  assignEventCoverImage,
  assignEventCoverImageInputSchema,
  assignExternalAppImage,
  assignExternalAppImageInputSchema,
  assignManufacturerImage,
  assignManufacturerImageInputSchema,
  assignRoleImage,
  assignRoleImageInputSchema,
  assignRoleTagImage,
  assignRoleTagImageInputSchema,
  assignWikiPageIcon,
  assignWikiPageIconInputSchema,
  idSchema,
  linkWikiPageUpload,
  linkWikiPageUploadInputSchema,
  NotFoundError,
  type Actor,
  type ApplicationContext,
} from "@sam-monorepo/application";
import { RoleImageAttribute, UploadCategory } from "@sam-monorepo/domain";
import { NextResponse } from "next/server";
import * as z from "zod";

/** The wire contract of `uploadFile`, see `UploadTarget` */
const bodySchema = z.discriminatedUnion("resourceType", [
  z.object({
    resourceType: z.literal(UploadTargetType.Manufacturer),
    resourceId: idSchema,
    resourceAttribute: z.enum(ManufacturerUploadAttribute),
    uploadId: idSchema,
  }),
  /** `uploadId: null` removes the cover image */
  z.object({
    resourceType: z.literal(UploadTargetType.Event),
    resourceAttribute: z.enum(EventUploadAttribute),
    resourceId: idSchema,
    uploadId: idSchema.nullable(),
  }),
  /** `uploadId: null` removes the image */
  z.object({
    resourceType: z.literal(UploadTargetType.ExternalApp),
    resourceAttribute: z.enum(ExternalAppUploadAttribute),
    resourceId: idSchema,
    uploadId: idSchema.nullable(),
  }),
  z.object({
    resourceType: z.literal(UploadTargetType.Role),
    resourceAttribute: z.enum(RoleImageAttribute),
    resourceId: idSchema,
    uploadId: idSchema,
  }),
  z.object({
    resourceType: z.literal(UploadTargetType.RoleTag),
    resourceAttribute: z.enum(RoleTagUploadAttribute),
    resourceId: idSchema,
    uploadId: idSchema,
  }),
  z.discriminatedUnion("resourceAttribute", [
    /** Links an upload to the wiki page that embeds it */
    z.object({
      resourceType: z.literal(UploadTargetType.WikiPage),
      resourceAttribute: z.literal(WikiPageUploadAttribute.Uploads),
      resourceId: idSchema,
      uploadId: idSchema,
      kind: z.enum(UploadCategory),
    }),
    /** `uploadId: null` removes the icon */
    z.object({
      resourceType: z.literal(UploadTargetType.WikiPage),
      resourceAttribute: z.literal(WikiPageUploadAttribute.Icon),
      resourceId: idSchema,
      uploadId: idSchema.nullable(),
    }),
  ]),
]);

interface AssignmentResult {
  readonly probeUploadId: string | null;
  /** Work after the assignment that did not go through */
  readonly warning: string | null;
}

const assignWikiPageUpload = async (
  context: ApplicationContext,
  actor: Actor,
  body: Extract<
    z.output<typeof bodySchema>,
    { resourceType: UploadTargetType.WikiPage }
  >,
): Promise<AssignmentResult> => {
  switch (body.resourceAttribute) {
    case WikiPageUploadAttribute.Icon: {
      const result = await assignWikiPageIcon(
        context,
        actor,
        assignWikiPageIconInputSchema.parse({
          page_id: body.resourceId,
          upload_id: body.uploadId,
        }),
      );
      return { probeUploadId: result.probe_upload_id, warning: null };
    }

    case WikiPageUploadAttribute.Uploads: {
      const result = await linkWikiPageUpload(
        context,
        actor,
        linkWikiPageUploadInputSchema.parse({
          page_id: body.resourceId,
          upload_id: body.uploadId,
          kind: body.kind,
        }),
      );
      return { probeUploadId: result.probe_upload_id, warning: null };
    }

    default:
      throw new Error(`Unknown wiki page attribute: ${body satisfies never}`);
  }
};

const assignUpload = async (
  context: ApplicationContext,
  actor: Actor,
  body: z.output<typeof bodySchema>,
): Promise<AssignmentResult> => {
  switch (body.resourceType) {
    case UploadTargetType.WikiPage:
      return assignWikiPageUpload(context, actor, body);

    case UploadTargetType.Event: {
      const result = await assignEventCoverImage(
        context,
        actor,
        assignEventCoverImageInputSchema.parse({
          event_id: body.resourceId,
          upload_id: body.uploadId,
        }),
      );
      return {
        probeUploadId: result.probe_upload_id,
        warning:
          getDiscordSyncWarning(result.discord) ??
          getDiscordCoverImageWarning(result.discord),
      };
    }

    case UploadTargetType.Manufacturer: {
      const result = await assignManufacturerImage(
        context,
        actor,
        assignManufacturerImageInputSchema.parse({
          manufacturer_id: body.resourceId,
          upload_id: body.uploadId,
        }),
      );
      return { probeUploadId: result.probe_upload_id, warning: null };
    }

    case UploadTargetType.ExternalApp: {
      const result = await assignExternalAppImage(
        context,
        actor,
        assignExternalAppImageInputSchema.parse({
          external_app_id: body.resourceId,
          upload_id: body.uploadId,
        }),
      );
      return { probeUploadId: result.probe_upload_id, warning: null };
    }

    case UploadTargetType.Role: {
      const result = await assignRoleImage(
        context,
        actor,
        assignRoleImageInputSchema.parse({
          role_id: body.resourceId,
          attribute: body.resourceAttribute,
          upload_id: body.uploadId,
        }),
      );
      return { probeUploadId: result.probe_upload_id, warning: null };
    }

    case UploadTargetType.RoleTag: {
      const result = await assignRoleTagImage(
        context,
        actor,
        assignRoleTagImageInputSchema.parse({
          tag_id: body.resourceId,
          upload_id: body.uploadId,
        }),
      );
      return { probeUploadId: result.probe_upload_id, warning: null };
    }

    default:
      throw new Error(`Unknown upload target: ${body satisfies never}`);
  }
};

export async function PATCH(request: Request) {
  try {
    const authentication = await requireAuthenticationApi(
      "/api/upload/assign",
      "PATCH",
    );

    const body = bodySchema.parse(await request.json());

    const { probeUploadId, warning } = await assignUpload(
      getApplicationContext(),
      await toActor(authentication.session),
      body,
    );

    if (probeUploadId) probeUploadImageDimensions(probeUploadId);

    return NextResponse.json(warning ? { warning } : {});
  } catch (error) {
    // The route refuses a target or an upload that does not exist as a bad
    // request
    if (error instanceof NotFoundError)
      return NextResponse.json({ error: "Bad Request" }, { status: 400 });

    if (isApplicationError(error))
      return mapApplicationErrorToRouteResponse(error);

    return apiErrorHandler(error);
  }
}
