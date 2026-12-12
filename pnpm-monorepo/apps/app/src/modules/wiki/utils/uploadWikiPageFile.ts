import { getPublicUploadUrl } from "@/modules/common/utils/getPublicUploadUrl";
import {
  formatUploadSizeError,
  UploadError,
  UploadFailure,
  uploadFile,
} from "@/modules/common/utils/uploadFile";
import {
  UploadTargetType,
  WikiPageUploadAttribute,
} from "@/modules/common/utils/uploadTarget";
import {
  isAllowedImageMimeType,
  isAttachmentMimeType,
  MAXIMUM_ATTACHMENT_SIZE_BYTES,
  MAXIMUM_IMAGE_SIZE_BYTES,
  UploadCategory,
} from "@sam-monorepo/domain";

interface UploadedWikiPageFile {
  readonly uploadId: string;
  readonly fileName: string;
  readonly size: number;
  readonly mimeType: string;
}

const MIME_TYPES_BY_EXTENSION: Readonly<Record<string, string>> = {
  md: "text/markdown",
  markdown: "text/markdown",
  yml: "application/yaml",
  yaml: "application/yaml",
  toml: "application/toml",
  sql: "application/sql",
  log: "text/plain",
  ini: "text/plain",
  conf: "text/plain",
  cfg: "text/plain",
  env: "text/plain",
};

/**
 * Browsers leave `file.type` empty for types their platform has no
 * registered mapping for (most developer text formats: Markdown, YAML,
 * TOML, logs, …), or give a type that the upload does not accept — fall back
 * to the file extension for those. The upload stores the other text formats
 * (source code, logs, …) as `text/plain`, which a browser never executes.
 */
const resolveWikiFileMimeType = (file: File): string => {
  if (isAllowedImageMimeType(file.type) || isAttachmentMimeType(file.type))
    return file.type;
  const extension = file.name.split(".").pop()?.toLowerCase() ?? "";
  const mimeTypeOfExtension = MIME_TYPES_BY_EXTENSION[extension];
  if (mimeTypeOfExtension) return mimeTypeOfExtension;
  if (file.type.startsWith("text/")) return "text/plain";
  return file.type;
};

const isMimeTypeOfKind = (kind: UploadCategory, mimeType: string) =>
  kind === UploadCategory.Image
    ? isAllowedImageMimeType(mimeType)
    : isAttachmentMimeType(mimeType);

/**
 * A file picker gives the kind that the user selected ("Bild" or
 * "Dateianhang"). A type that both kinds accept (SVG) then follows the
 * picker. A drop or a paste gives no kind: an image type then makes an image.
 */
export const getWikiUploadKind = (
  file: File,
  pickedKind?: UploadCategory,
): UploadCategory | null => {
  const mimeType = resolveWikiFileMimeType(file);
  if (pickedKind && isMimeTypeOfKind(pickedKind, mimeType)) return pickedKind;
  if (isAllowedImageMimeType(mimeType)) return UploadCategory.Image;
  if (isAttachmentMimeType(mimeType)) return UploadCategory.Attachment;
  return null;
};

export const getWikiImageUrl = (uploadId: string) =>
  getPublicUploadUrl(uploadId);

const getUploadFailureMessage = (
  failure: UploadFailure,
  maximumSizeBytes: number,
) => {
  switch (failure) {
    case UploadFailure.TooLarge:
      return formatUploadSizeError(maximumSizeBytes);
    case UploadFailure.Register:
      return "Der Upload konnte nicht gestartet werden.";
    case UploadFailure.Send:
      return "Der Upload ist fehlgeschlagen. Bitte erneut versuchen.";
    case UploadFailure.Attach:
      return "Der Upload konnte der Seite nicht zugeordnet werden.";
    default:
      throw new Error(`Unknown upload failure: ${failure satisfies never}`);
  }
};

/**
 * Assigns the upload to the page so that attachment downloads can be
 * permission-checked. Throws with a German message suitable for a toast.
 */
export const uploadWikiPageFile = async (
  file: File,
  pageId: string,
  kind: UploadCategory,
): Promise<UploadedWikiPageFile> => {
  const maximumSizeBytes =
    kind === UploadCategory.Attachment
      ? MAXIMUM_ATTACHMENT_SIZE_BYTES
      : MAXIMUM_IMAGE_SIZE_BYTES;

  try {
    const uploaded = await uploadFile(file, {
      maximumSizeBytes,
      mimeType: resolveWikiFileMimeType(file),
      target: {
        resourceType: UploadTargetType.WikiPage,
        resourceId: pageId,
        resourceAttribute: WikiPageUploadAttribute.Uploads,
        kind,
      },
    });

    return {
      uploadId: uploaded.uploadId,
      fileName: file.name,
      size: file.size,
      mimeType: uploaded.mimeType,
    };
  } catch (error) {
    if (!(error instanceof UploadError)) throw error;
    throw new Error(getUploadFailureMessage(error.failure, maximumSizeBytes), {
      cause: error,
    });
  }
};
