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
  constructor(
    readonly failure: UploadFailure,
    options?: ErrorOptions,
  ) {
    super(`The upload failed: ${failure}`, options);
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
 * Each error of the step (a network error, a timeout, an error status, a
 * body that is not valid) becomes an `UploadError` of the step
 */
const runStep = async <Result>(
  failure: UploadFailure,
  step: () => Promise<Result>,
): Promise<Result> => {
  try {
    return await step();
  } catch (error) {
    throw new UploadError(failure, { cause: error });
  }
};

const requireOk = (response: Response) => {
  if (!response.ok)
    throw new Error(`The response has the status ${response.status}`);
};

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

const assign = (
  target: UploadTarget,
  uploadId: string | null,
  signal?: AbortSignal,
): Promise<string | null> =>
  runStep(UploadFailure.Attach, async () => {
    const response = await fetch("/api/upload/assign", {
      method: "PATCH",
      body: JSON.stringify({ ...target, uploadId }),
      signal: withTimeout(10_000, signal),
    });
    requireOk(response);

    return readAssignWarning(response);
  });

/**
 * Removes the image of a target that can be empty (an event cover, a wiki
 * icon). Gives the warning of the route.
 *
 * @throws UploadError
 */
export const removeUploadedImage = (target: ImageUploadTarget) =>
  assign(target, null);

interface UploadFileOptions {
  readonly maximumSizeBytes: number;
  /** Without it, the type of the file. The presigned URL signs it. */
  readonly mimeType?: string;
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
  { maximumSizeBytes, mimeType = file.type, target, signal }: UploadFileOptions,
): Promise<UploadedFile> => {
  if (file.size > maximumSizeBytes)
    throw new UploadError(UploadFailure.TooLarge);

  const created = await runStep(UploadFailure.Register, async () => {
    const response = await fetch("/api/upload", {
      method: "POST",
      body: JSON.stringify({
        // Only the uploads of a wiki page have a category
        category: target && "kind" in target ? target.kind : undefined,
        fileName: encodeURIComponent(file.name),
        mimeType,
        size: file.size,
      }),
      signal: withTimeout(10_000, signal),
    });
    requireOk(response);

    return createUploadResponseSchema.parse(await response.json());
  });

  await runStep(UploadFailure.Send, async () => {
    const response = await fetch(created.presignedUploadUrl, {
      method: "PUT",
      body: file,
      // The presigned URL signs the Content-Type, thus it must match exactly.
      // Also for a type from the file extension: then `file.type` is empty,
      // and fetch would send no Content-Type.
      headers: { "Content-Type": mimeType },
      // A file can have 25 MB, and an uplink can be slow
      signal: withTimeout(5 * 60_000, signal),
    });
    requireOk(response);
  });

  const warning = target ? await assign(target, created.item.id, signal) : null;

  return { uploadId: created.item.id, mimeType, warning };
};
