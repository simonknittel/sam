"use client";

import {
  Button2,
  Button2ColorSchema,
  Button2Variant,
} from "@/modules/common/components/Button2";
import { FaSearch } from "react-icons/fa";
import { useCmdKContext } from "../CmdK/CmdKContext";
import { useMobileActionBarFlyout } from "./MobileActionBarFlyout";

/** Opens the menu of Ctrl+K, because phones and tablets have no such keys */
export const Search = () => {
  const flyout = useMobileActionBarFlyout();
  const { setOpen } = useCmdKContext();

  const handleClick = () => {
    // The menu opens below the flyout
    flyout.hide();
    setOpen(true);
  };

  return (
    <Button2
      type="button"
      variant={Button2Variant.Secondary}
      colorSchema={Button2ColorSchema.InteractionMuted}
      className="w-full"
      onClick={handleClick}
    >
      <FaSearch />
      Suche
    </Button2>
  );
};
