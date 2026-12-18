"use client";

import { useAuthentication } from "@/modules/auth/hooks/useAuthentication";
import { useTabsContext } from "@/modules/common/components/tabs/TabsContext";
import { ActionRequestList } from "../action-log/ActionRequestList";
import { SharingPopoverSection } from "./SharingPopoverSection";
import { SharingPopoverTab } from "./SharingPopoverTab";

/**
 * The action log of the own game: who requested which action, and its
 * result. The panels of the popover stay mounted, thus the list reads the
 * log only while its tab is open.
 */
export const ActionLogSection = () => {
  const authentication = useAuthentication();
  const { activeTab } = useTabsContext();
  const ownCitizenId = authentication && authentication.session.entity?.id;

  return (
    <SharingPopoverSection heading="Aktionsprotokoll">
      <p className="text-sm text-neutral-400">
        Hier siehst du, wer zuletzt Aktionen in deinem Spiel ausgelöst hat und
        was daraus wurde.
      </p>

      {ownCitizenId && activeTab === SharingPopoverTab.ActionLog && (
        <ActionRequestList
          ownerCitizenId={ownCitizenId}
          viewerCitizenId={ownCitizenId}
          emptyText="Bisher hat niemand Aktionen in deinem Spiel ausgelöst."
        />
      )}
    </SharingPopoverSection>
  );
};
