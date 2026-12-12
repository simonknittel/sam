"use client";

import { YesNoCheckbox } from "@/modules/common/components/form/YesNoCheckbox";
import { Tile } from "@/modules/common/components/Tile";
import { saveSetting } from "@/modules/settings/actions/saveSetting";
import { SettingInputName } from "@/modules/settings/utils/settingFormData";
import { SettingKey } from "@sam-monorepo/domain";
import { useId } from "react";
import { NotificationSettingsForm } from "./NotificationSettingsForm";

interface Props {
  readonly className?: string;
  readonly isEnabled: boolean;
}

export const InboxAutoOpenSetting = ({ className, isEnabled }: Props) => {
  const inputId = useId();

  return (
    <Tile heading="Inbox" className={className}>
      <NotificationSettingsForm
        action={saveSetting}
        className="flex items-center gap-4"
      >
        <input
          type="hidden"
          name={SettingInputName.Key}
          value={SettingKey.InboxAutoOpen}
        />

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

        <YesNoCheckbox
          id={inputId}
          name={SettingInputName.Value}
          value="true"
          defaultChecked={isEnabled}
          hideLabel
          className="flex-none"
        />
      </NotificationSettingsForm>
    </Tile>
  );
};
