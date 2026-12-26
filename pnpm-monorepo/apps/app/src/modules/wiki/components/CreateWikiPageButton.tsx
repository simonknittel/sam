"use client";

import { Button2 } from "@/modules/common/components/Button2";
import { FaPlus } from "react-icons/fa";
import { useCreateWikiPage } from "./CreateWikiPageProvider";

const LABEL = "Neu: Wiki-Seite";

interface Props {
  /**
   * Shown disabled when there is nowhere to create: the viewer manages no
   * page and may not create at the top level either.
   */
  readonly canCreate: boolean;
}

/**
 * Replaces `AppCreateMenu` in the wiki: its modal selects the open page as
 * the parent and can paste copied pages.
 */
export const CreateWikiPageButton = ({ canCreate }: Props) => {
  const { openCreateWikiPageModal } = useCreateWikiPage();

  return (
    <Button2
      type="button"
      onClick={() => openCreateWikiPageModal()}
      disabled={!canCreate}
      title={
        canCreate
          ? LABEL
          : "Neue Seiten kannst du nur in Seiten anlegen, die du verwaltest"
      }
      aria-label={LABEL}
    >
      <FaPlus />
      Neu
    </Button2>
  );
};
