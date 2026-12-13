"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { FaLock } from "react-icons/fa";
import { useWikiPagePermissionsDialog } from "./WikiPagePermissionsDialogContext";

export const WikiPagePermissionsButton = () => {
  const renderDialog = useWikiPagePermissionsDialog();
  if (!renderDialog) return null;

  return renderDialog(
    <Button2
      type="button"
      variant={Button2Variant.IconOnly}
      tooltip="Berechtigungen"
    >
      <FaLock />
    </Button2>,
  );
};
