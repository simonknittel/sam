"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { DialogForm } from "@/modules/common/components/DialogForm";
import Note from "@/modules/common/components/Note";
import { FaTrash } from "react-icons/fa";
import { deleteWikiPage } from "../actions/deleteWikiPage";
import { useWikiPageHrefMode } from "./WikiPageHrefModeProvider";

interface Props {
  readonly className?: string;
  readonly pageId: string;
  readonly title: string;
  readonly descendantCount: number;
}

/**
 * An error shows as a toast: when a different user deleted the page before,
 * the refreshed page has no dialog anymore
 */
export const DeleteWikiPageButton = ({
  className,
  pageId,
  title,
  descendantCount,
}: Props) => {
  const { variantId } = useWikiPageHrefMode();

  return (
    <DialogForm
      trigger={
        <Button2
          type="button"
          variant={Button2Variant.IconOnly}
          className={className}
          tooltip="Seite löschen"
        >
          <FaTrash />
        </Button2>
      }
      heading="Seite löschen"
      action={deleteWikiPage}
      hiddenFields={[
        { name: "id", value: pageId },
        { name: "variantId", value: variantId },
      ]}
      submitLabel="Löschen"
      submitIcon={<FaTrash />}
    >
      <p>
        Soll die Seite &quot;{title}&quot;
        {descendantCount > 0 && (
          <>
            {" "}
            inklusive <strong>{descendantCount} Unterseite(n)</strong>
          </>
        )}{" "}
        gelöscht werden?
      </p>

      <Note
        type="info"
        className="mt-4"
        message="Gelöschte Seiten können 30 Tage lang aus dem Papierkorb wiederhergestellt werden."
      />
    </DialogForm>
  );
};
