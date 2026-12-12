import type { UploadCategory } from "@sam-monorepo/domain";
import * as z from "zod/mini";
import type { ImageUploadTarget, UploadTarget } from "./uploadTarget";

/** Response of POST /api/upload */
const createUploadResponseSchema = z.object({
  item: z.object({ id: z.string() }),
  presignedUploadUrl: z.url(),
});

const assignResponseSchema = z.object({ warning: z.optional(z.string()) });

/** The step of the upload that failed */
export enum UploadFailure {
  TooLarge = "too_large",
  Register = "register",
  Send = "send",
  Attach = "attach",
}

export class UploadError extends Error {
  constructor(readonly failure: UploadFailure) {
    super(`The upload failed: ${failure}`);
    this.name = "UploadError";
  }
}

export const formatUploadSizeError = (maximumSizeBytes: number) =>
  `Die Datei ist zu groß (maximal ${maximumSizeBytes / 1024 / 1024} MB).`;

const withTimeout = (milliseconds: number, signal: AbortSignal | undefined) =>
  signal
    ? AbortSignal.any([signal, AbortSignal.timeout(milliseconds)])
    : AbortSignal.timeout(milliseconds);

/**
 * The target is attached, thus a warning only reports work after the
 * assignment that the route could not finish (for example the update of a
 * published Discord event). An unreadable body is no error.
 */
const readAssignWarning = async (response: Response) => {
  try {
    const body: unknown = await response.json();
    return assignResponseSchema.safeParse(body).data?.warning ?? null;
  } catch {
    return null;
  }
};

const assign = async (
  target: UploadTarget,
  uploadId: string | null,
  signal?: AbortSignal,
): Promise<string | null> => {
  const response = await fetch("/api/upload/assign", {
    method: "PATCH",
    body: JSON.stringify(
      "kind" in target
        ? { ...target, uploadId }
        : { ...target, imageId: uploadId },
    ),
    signal: withTimeout(10_000, signal),
  });
  if (!response.ok) throw new UploadError(UploadFailure.Attach);

  return readAssignWarning(response);
};

/**
 * Removes the image of a target that can be empty (an event cover, a wiki
 * icon). Gives the warning of the route.
 */
export const removeUploadedImage = (target: ImageUploadTarget) =>
  assign(target, null);

interface UploadFileOptions {
  readonly maximumSizeBytes: number;
  /** Without it, the type of the file. The presigned URL signs it. */
  readonly mimeType?: string;
  /** The image uploads outside the wiki editor send none */
  readonly category?: UploadCategory;
  /** Without a target, the caller saves the id, for example a form */
  readonly target?: UploadTarget;
  readonly signal?: AbortSignal;
}

export interface UploadedFile {
  readonly uploadId: string;
  readonly mimeType: string;
  /** Work after the assignment that did not go through */
  readonly warning: string | null;
}

/**
 * Registers the upload, sends the file to the storage and attaches the upload
 * to its target. The server checks the limits and the types again.
 *
 * @throws UploadError
 */
export const uploadFile = async (
  file: File,
  {
    maximumSizeBytes,
    mimeType = file.type,
    category,
    target,
    signal,
  }: UploadFileOptions,
): Promise<UploadedFile> => {
  if (file.size > maximumSizeBytes)
    throw new UploadError(UploadFailure.TooLarge);

  const createResponse = await fetch("/api/upload", {
    method: "POST",
    body: JSON.stringify({
      category,
      fileName: encodeURIComponent(file.name),
      mimeType,
      size: file.size,
    }),
    signal: withTimeout(10_000, signal),
  });
  if (!createResponse.ok) throw new UploadError(UploadFailure.Register);
  const { data: created } = createUploadResponseSchema.safeParse(
    await createResponse.json(),
  );
  if (!created) throw new UploadError(UploadFailure.Register);

  const putResponse = await fetch(created.presignedUploadUrl, {
    method: "PUT",
    body: file,
    // The presigned URL signs the Content-Type, thus it must match exactly.
    // Also for a type from the file extension: then `file.type` is empty, and
    // fetch would send no Content-Type.
    headers: { "Content-Type": mimeType },
    // A file can have 25 MB, and an uplink can be slow
    signal: withTimeout(5 * 60_000, signal),
  });
  if (!putResponse.ok) throw new UploadError(UploadFailure.Send);

  const warning = target ? await assign(target, created.item.id, signal) : null;

  return { uploadId: created.item.id, mimeType, warning };
};
