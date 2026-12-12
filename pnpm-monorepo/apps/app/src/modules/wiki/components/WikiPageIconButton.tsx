"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { AttachedImageUpload } from "@/modules/common/components/ImageUpload";
import Modal from "@/modules/common/components/Modal";
import {
  UploadTargetType,
  WikiPageUploadAttribute,
} from "@/modules/common/utils/uploadTarget";
import clsx from "clsx";
import { useState } from "react";
import { FaRegImage } from "react-icons/fa";
import { WikiPageIcon } from "./WikiPageIcon";

interface Props {
  readonly pageId: string;
  readonly iconId: string | null;
  readonly canAdmin: boolean;
}

export const WikiPageIconButton = ({ pageId, iconId, canAdmin }: Props) => {
  const [isOpen, setIsOpen] = useState(false);

  if (!canAdmin)
    return iconId ? (
      <WikiPageIcon iconId={iconId} size={28} className="size-7" />
    ) : null;

  return (
    <>
      <Button2
        type="button"
        onClick={() => setIsOpen(true)}
        variant={Button2Variant.IconOnly}
        tooltip={iconId ? "Icon bearbeiten" : "Icon hinzufügen"}
      >
        {iconId ? (
          <WikiPageIcon iconId={iconId} size={28} className="size-7" />
        ) : (
          <FaRegImage />
        )}
      </Button2>

      <Modal
        isOpen={isOpen}
        onRequestClose={() => setIsOpen(false)}
        className="w-96"
        heading={<h2>Icon bearbeiten</h2>}
      >
        <AttachedImageUpload
          label="Icon"
          target={{
            resourceType: UploadTargetType.WikiPage,
            resourceId: pageId,
            resourceAttribute: WikiPageUploadAttribute.Icon,
          }}
          imageId={iconId}
          width={128}
          height={128}
          className={clsx(
            "size-32 rounded-secondary border border-neutral-700 text-neutral-500 transition-colors hover:border-neutral-500 hover:text-neutral-300",
            {
              "flex items-center justify-center after:content-['Bild_hochladen']":
                !iconId,
            },
          )}
          imageClassName="size-32"
          pendingClassName="size-32"
          removeLabel="Entfernen"
          onRemoved={() => setIsOpen(false)}
        >
          <p className="mt-1 text-sm text-neutral-500">
            nur 1:1, wird in Listen auf 16&thinsp;px verkleinert
          </p>
        </AttachedImageUpload>
      </Modal>
    </>
  );
};
