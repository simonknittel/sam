"use client";

import { Tile } from "@/modules/common/components/Tile";
import { SettingSwitch } from "@/modules/settings/components/SettingSwitch";
import { SettingSwitchesForm } from "@/modules/settings/components/SettingSwitchesForm";
import { SettingKey } from "@sam-monorepo/domain";
import { useId } from "react";

interface Props {
  readonly className?: string;
  readonly isEnabled: boolean;
}

export const InboxAutoOpenSetting = ({ className, isEnabled }: Props) => {
  const inputId = useId();

  return (
    <Tile heading="Inbox" className={className}>
      <SettingSwitchesForm>
        <div className="flex items-center gap-4">
          <div className="flex-1">
            <label htmlFor={inputId} className="cursor-pointer">
              Automatisch öffnen
            </label>

            <p className="max-w-prose text-sm text-neutral-500">
              Auf dem Desktop öffnet sich die Inbox von selbst, wenn beim Laden
              der Seite ungelesene Benachrichtigungen da sind oder eine neue
              eintrifft.
            </p>
          </div>

          <SettingSwitch
            id={inputId}
            settingKey={SettingKey.InboxAutoOpen}
            defaultChecked={isEnabled}
            hideLabel
            className="flex-none"
          />
        </div>
      </SettingSwitchesForm>
    </Tile>
  );
};
