"use client";

import {
  Collapsible,
  CollapsibleVariant,
} from "@/modules/common/components/Collapsible";
import Modal, { ModalFooter } from "@/modules/common/components/Modal";
import { SubmitButton } from "@/modules/common/components/SubmitButton";
import type { ReactNode } from "react";
import { FaSave } from "react-icons/fa";
import type { WikiPageAccessGroup } from "../utils/resolveWikiPageEffectivePermissions";
import { WikiPageAccessTable } from "./WikiPageAccessTable";

interface Props {
  readonly isOpen: boolean;
  readonly onRequestClose: () => void;
  readonly formAction: (formData: FormData) => void;
  readonly pageId: string;
  readonly accessGroups: readonly WikiPageAccessGroup[];
  readonly emptyLabel: string;
  /** The settings, each in a `WikiPagePermissionsSection` */
  readonly children: ReactNode;
}

/**
 * The frame of the permission dialogs of the wiki and of the event
 * briefings, so that both keep the same layout
 */
export const WikiPagePermissionsDialog = ({
  isOpen,
  onRequestClose,
  formAction,
  pageId,
  accessGroups,
  emptyLabel,
  children,
}: Props) => (
  <Modal
    isOpen={isOpen}
    onRequestClose={onRequestClose}
    className="w-160"
    heading={<h2>Berechtigungen</h2>}
  >
    <form action={formAction}>
      <input type="hidden" name="id" value={pageId} />

      <Collapsible
        variant={CollapsibleVariant.Section}
        heading="Wer hat Zugriff?"
      >
        <WikiPageAccessTable groups={accessGroups} emptyLabel={emptyLabel} />
      </Collapsible>

      {children}

      <ModalFooter>
        <SubmitButton icon={<FaSave />}>Speichern</SubmitButton>
      </ModalFooter>
    </form>
  </Modal>
);

interface SectionProps {
  readonly heading: string;
  readonly children: ReactNode;
}

export const WikiPagePermissionsSection = ({
  heading,
  children,
}: SectionProps) => (
  <Collapsible
    className="mt-4"
    variant={CollapsibleVariant.Section}
    heading={heading}
    defaultExpanded
  >
    {children}
  </Collapsible>
);
