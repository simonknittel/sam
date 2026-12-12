"use client";

import { toastWarning } from "@/modules/actions/utils/toastWarning";
import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { getPublicUploadUrl } from "@/modules/common/utils/getPublicUploadUrl";
import {
  IMAGE_MIME_TYPES,
  MAXIMUM_IMAGE_SIZE_BYTES,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent, type ReactNode } from "react";
import toast from "react-hot-toast";
import { FaTrash } from "react-icons/fa";
import {
  formatUploadSizeError,
  removeUploadedImage,
  UploadError,
  UploadFailure,
  uploadFile,
} from "../utils/uploadFile";
import type { ImageUploadTarget } from "../utils/uploadTarget";

const IMAGE_ACCEPT = IMAGE_MIME_TYPES.join(",");

/** Gives null after an error toast, or without one when it was cancelled */
const uploadImage = async (
  file: File,
  options: {
    readonly target?: ImageUploadTarget;
    readonly signal?: AbortSignal;
  },
) => {
  try {
    return await uploadFile(file, {
      maximumSizeBytes: MAXIMUM_IMAGE_SIZE_BYTES,
      ...options,
    });
  } catch (error) {
    if (options.signal?.aborted) return null;
    if (
      error instanceof UploadError &&
      error.failure === UploadFailure.TooLarge
    )
      toast.error(formatUploadSizeError(MAXIMUM_IMAGE_SIZE_BYTES));
    else {
      console.error(error);
      toast.error("Beim Upload ist ein Fehler aufgetreten.");
    }
    return null;
  }
};

/** Gives null after an error toast */
const removeImage = async (target: ImageUploadTarget) => {
  try {
    return { warning: await removeUploadedImage(target) };
  } catch (error) {
    console.error(error);
    toast.error("Beim Entfernen ist ein Fehler aufgetreten.");
    return null;
  }
};

const getSelectedFile = (changeEvent: ChangeEvent<HTMLInputElement>) =>
  changeEvent.target.files?.[0] ?? null;

interface AttachedImageUploadProps {
  readonly className?: string;
  readonly imageClassName?: string;
  readonly pendingClassName?: string;
  readonly width: number;
  readonly height: number;
  /** The upload replaces the image of the target at once */
  readonly target: ImageUploadTarget;
  readonly imageId?: string | null;
  readonly imageMimeType?: string;
  /** Below the image, for example a hint about the size */
  readonly children?: ReactNode;
  /**
   * Shows a button with this label that removes the image. Only for a target
   * that can be empty (an event cover, a wiki icon).
   */
  readonly removeLabel?: string;
  readonly onRemoved?: () => void;
}

/** The image is the file input: a click on it selects a new image */
const AttachedImageUpload = ({
  className,
  imageClassName,
  pendingClassName,
  width,
  height,
  target,
  imageId,
  imageMimeType,
  children,
  removeLabel,
  onRemoved,
}: AttachedImageUploadProps) => {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const [isRemoving, setIsRemoving] = useState(false);

  const handleChange = async (changeEvent: ChangeEvent<HTMLInputElement>) => {
    const file = getSelectedFile(changeEvent);
    if (!file) return;

    setIsPending(true);
    const uploaded = await uploadImage(file, { target });
    setIsPending(false);
    if (!uploaded) return;

    router.refresh();
    toast.success("Erfolgreich hochgeladen");
    if (uploaded.warning) toastWarning(uploaded.warning);
  };

  const handleRemove = async () => {
    setIsRemoving(true);
    const removed = await removeImage(target);
    setIsRemoving(false);
    if (!removed) return;

    router.refresh();
    toast.success("Erfolgreich entfernt");
    if (removed.warning) toastWarning(removed.warning);
    onRemoved?.();
  };

  return (
    <>
      <div className={clsx(className, "relative")}>
        {imageId && !isPending && (
          <Image
            src={getPublicUploadUrl(imageId)}
            alt=""
            width={width}
            height={height}
            className={clsx(imageClassName, "object-contain object-center")}
            unoptimized={
              imageMimeType
                ? ["image/svg+xml", "image/gif"].includes(imageMimeType)
                : true
            }
          />
        )}

        {isPending && (
          <div
            className={clsx(
              pendingClassName,
              "flex items-center justify-center",
            )}
          >
            <AsciiSpinner className="text-brand-red-500" />
          </div>
        )}

        <input
          type="file"
          onChange={handleChange}
          accept={IMAGE_ACCEPT}
          disabled={isPending}
          className="absolute inset-0 cursor-pointer opacity-0 file:cursor-pointer"
        />
      </div>

      {children}

      {removeLabel && imageId && (
        <Button2
          type="button"
          onClick={handleRemove}
          disabled={isRemoving}
          variant={Button2Variant.Secondary}
          className="mt-4"
        >
          {isRemoving ? <AsciiSpinner /> : <FaTrash />}
          {removeLabel}
        </Button2>
      )}
    </>
  );
};

interface ImageFormFieldProps {
  readonly className?: string;
  readonly width: number;
  readonly height: number;
  /** The form saves the id of the upload in this field */
  readonly name: string;
  readonly label: string;
  readonly hint: string;
  readonly removeLabel: string;
  readonly defaultUploadId?: string | null;
  /**
   * Submitted when the field is empty, so an update action can tell "no
   * image" apart from "field not part of this form". Omitted on create
   * forms, where an absent field simply means no image.
   */
  readonly emptyValue?: string;
}

const ImageFormField = ({
  className,
  width,
  height,
  name,
  label,
  hint,
  removeLabel,
  defaultUploadId,
  emptyValue,
}: ImageFormFieldProps) => {
  const [uploadId, setUploadId] = useState(defaultUploadId ?? null);
  const [pendingUpload, setPendingUpload] = useState<AbortController | null>(
    null,
  );

  const handleChange = async (changeEvent: ChangeEvent<HTMLInputElement>) => {
    const file = getSelectedFile(changeEvent);
    if (!file) return;

    const controller = new AbortController();
    setPendingUpload(controller);
    const uploaded = await uploadImage(file, { signal: controller.signal });
    setPendingUpload((current) => (current === controller ? null : current));
    if (uploaded && !controller.signal.aborted) setUploadId(uploaded.uploadId);
  };

  const cancelUpload = () => {
    pendingUpload?.abort();
    setPendingUpload(null);
  };

  return (
    <div className={clsx(className)}>
      <p>{label}</p>
      <p className="mt-1 text-xs text-white/40">{hint}</p>

      {/*
        Carries "no image" while none is selected — including mid-upload, so
        submitting during one is a removal rather than a silent no-op the
        update action would read as "field not part of this form".
      */}
      {!uploadId && emptyValue !== undefined && (
        <input type="hidden" name={name} value={emptyValue} />
      )}

      {uploadId ? (
        <div className="mt-2 flex flex-col gap-2">
          <input type="hidden" name={name} value={uploadId} />

          <Image
            src={getPublicUploadUrl(uploadId)}
            alt=""
            width={width}
            height={height}
            className="rounded-secondary object-cover"
            unoptimized
          />

          <Button2
            type="button"
            variant={Button2Variant.Secondary}
            onClick={() => setUploadId(null)}
            className="self-start"
          >
            <FaTrash />
            {removeLabel}
          </Button2>
        </div>
      ) : pendingUpload ? (
        <div className="mt-2 flex h-20 flex-col items-center justify-center gap-2 rounded-secondary border border-neutral-800">
          <AsciiSpinner className="text-brand-red-500" />

          <button
            type="button"
            onClick={cancelUpload}
            className="cursor-pointer text-xs text-neutral-500 hover:text-neutral-300 focus-visible:text-neutral-300 active:text-neutral-200"
          >
            Abbrechen
          </button>
        </div>
      ) : (
        <input
          type="file"
          onChange={handleChange}
          accept={IMAGE_ACCEPT}
          className="mt-2 block w-full cursor-pointer rounded-secondary border border-neutral-800 bg-neutral-900 p-2 text-sm file:mr-2 file:cursor-pointer"
        />
      )}
    </div>
  );
};

type Props = AttachedImageUploadProps | ImageFormFieldProps;

/**
 * One image field with two modes: with a `target`, an upload replaces the
 * image of the target at once. With a `name`, the field holds the id of the
 * upload, and the form saves it.
 */
export const ImageUpload = (props: Props) =>
  "target" in props ? (
    <AttachedImageUpload {...props} />
  ) : (
    <ImageFormField {...props} />
  );
