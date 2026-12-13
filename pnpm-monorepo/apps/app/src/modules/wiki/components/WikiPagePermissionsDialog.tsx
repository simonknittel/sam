"use client";

import type { ActionResponse } from "@/modules/actions/utils/createAction";
import {
  Collapsible,
  CollapsibleVariant,
} from "@/modules/common/components/Collapsible";
import {
  DialogForm,
  DialogFormWidth,
} from "@/modules/common/components/DialogForm";
import type { ReactElement, ReactNode } from "react";
import type { WikiPageAccessGroup } from "../utils/resolveWikiPageEffectivePermissions";
import { WikiPageAccessTable } from "./WikiPageAccessTable";

interface Props {
  readonly trigger: ReactElement;
  /** Gets the field `id` with the id of the page */
  readonly action: (formData: FormData) => Promise<ActionResponse>;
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
  trigger,
  action,
  pageId,
  accessGroups,
  emptyLabel,
  children,
}: Props) => (
  <DialogForm
    trigger={trigger}
    heading="Berechtigungen"
    width={DialogFormWidth.Wide}
    action={action}
    hiddenFields={[{ name: "id", value: pageId }]}
  >
    <Collapsible
      variant={CollapsibleVariant.Section}
      heading="Wer hat Zugriff?"
    >
      <WikiPageAccessTable groups={accessGroups} emptyLabel={emptyLabel} />
    </Collapsible>

    {children}
  </DialogForm>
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
