import type { RoleImageAttribute, UploadCategory } from "@sam-monorepo/domain";

/** The resources of `PATCH /api/upload/assign` */
export enum UploadTargetType {
  Manufacturer = "manufacturer",
  Event = "event",
  ExternalApp = "externalApp",
  Role = "role",
  RoleTag = "roleTag",
  WikiPage = "wikiPage",
}

export enum ManufacturerUploadAttribute {
  Image = "imageId",
}

export enum EventUploadAttribute {
  CoverImage = "coverImageId",
}

export enum ExternalAppUploadAttribute {
  Image = "imageId",
}

export enum RoleTagUploadAttribute {
  Icon = "iconId",
}

export enum WikiPageUploadAttribute {
  Uploads = "uploads",
  Icon = "iconId",
}

/**
 * An image attribute of a resource, for example the icon of a role. The
 * upload replaces the image.
 */
export type ImageUploadTarget = { readonly resourceId: string } & (
  | {
      readonly resourceType: UploadTargetType.Manufacturer;
      readonly resourceAttribute: ManufacturerUploadAttribute;
    }
  | {
      readonly resourceType: UploadTargetType.Event;
      readonly resourceAttribute: EventUploadAttribute;
    }
  | {
      readonly resourceType: UploadTargetType.ExternalApp;
      readonly resourceAttribute: ExternalAppUploadAttribute;
    }
  | {
      readonly resourceType: UploadTargetType.Role;
      readonly resourceAttribute: RoleImageAttribute;
    }
  | {
      readonly resourceType: UploadTargetType.RoleTag;
      readonly resourceAttribute: RoleTagUploadAttribute;
    }
  | {
      readonly resourceType: UploadTargetType.WikiPage;
      readonly resourceAttribute: WikiPageUploadAttribute.Icon;
    }
);

/** Links an image or an attachment to the wiki page that embeds it */
export interface WikiPageUploadsTarget {
  readonly resourceType: UploadTargetType.WikiPage;
  readonly resourceId: string;
  readonly resourceAttribute: WikiPageUploadAttribute.Uploads;
  readonly kind: UploadCategory;
}

export type UploadTarget = ImageUploadTarget | WikiPageUploadsTarget;
