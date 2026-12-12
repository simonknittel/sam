"use client";

import { useAuthentication } from "@/modules/auth/hooks/useAuthentication";
import YesNoCheckbox from "@/modules/common/components/form/YesNoCheckbox";
import { SettingSwitch } from "@/modules/settings/components/SettingSwitch";
import { SettingSwitchesForm } from "@/modules/settings/components/SettingSwitchesForm";
import type { SettingOutput } from "@sam-monorepo/application";
import {
  APP_NAMES,
  getSettingFamilyKey,
  NOTIFICATION_DEFINITIONS,
  NOTIFICATION_KINDS_WITH_SETTING,
  SettingFamily,
  type AppId,
  type NotificationDefinition,
  type NotificationKind,
  type NotificationSetting,
} from "@sam-monorepo/domain";
import clsx from "clsx";
import { FaDesktop, FaInfoCircle, FaMobile } from "react-icons/fa";

interface NotificationSettingItem {
  readonly kind: NotificationKind;
  readonly setting: NotificationSetting;
}

/** One section for each app, in the sequence of the kinds */
const SETTING_ITEMS_BY_APP: ReadonlyMap<AppId, NotificationSettingItem[]> =
  Map.groupBy(
    NOTIFICATION_KINDS_WITH_SETTING.flatMap((kind) => {
      const { appId, setting }: NotificationDefinition =
        NOTIFICATION_DEFINITIONS[kind];

      return appId && setting ? [{ appId, kind, setting }] : [];
    }),
    ({ appId }) => appId,
  );

interface Props {
  readonly className?: string;
  readonly settings: readonly SettingOutput[];
}

export const NotificationSettings = ({ className, settings }: Props) => {
  const authentication = useAuthentication();
  if (!authentication || !authentication.session.entity)
    throw new Error("Unauthorized");

  return (
    <SettingSwitchesForm className={clsx("flex flex-col gap-0.5", className)}>
      <p className="max-w-prose px-4 text-sm text-neutral-500">
        Browser-Benachrichtigungen werden nur an Geräte zugestellt, auf denen du
        sie genehmigt hast.
      </p>

      <div className="flex gap-2 px-4 text-neutral-500">
        <div className="flex-1" />

        <div className="flex w-16 flex-none flex-col items-center justify-center text-center">
          <span className="flex w-full flex-1 items-center justify-center gap-1">
            <FaInfoCircle />
          </span>

          <p className="w-full font-mono text-xs uppercase">On-site</p>
        </div>

        <div className="flex w-16 flex-none flex-col items-center justify-center text-center">
          <span className="flex w-full flex-1 items-center justify-center gap-1">
            <FaMobile /> / <FaDesktop />
          </span>

          <p className="w-full font-mono text-xs uppercase">Browser</p>
        </div>
      </div>

      {[...SETTING_ITEMS_BY_APP].map(([appId, items]) => (
        <AppSettings
          key={appId}
          title={APP_NAMES[appId]}
          items={items}
          settings={settings}
        />
      ))}
    </SettingSwitchesForm>
  );
};

interface AppSettingsProp {
  readonly title: string;
  readonly items: readonly NotificationSettingItem[];
  readonly settings: readonly SettingOutput[];
}

const AppSettings = ({ title, items, settings }: AppSettingsProp) => {
  return (
    <article className="rounded-primary bg-secondary p-4">
      <h2 className="border-b border-white/5 pb-2 font-mono text-xl font-bold uppercase">
        {title}
      </h2>

      <div className="mt-4 flex flex-col gap-2">
        {items.map((item) => (
          <SingleNotificationSettings
            key={item.kind}
            item={item}
            settings={settings}
          />
        ))}
      </div>
    </article>
  );
};

interface SingleNotificationSettingsProps {
  readonly item: NotificationSettingItem;
  readonly settings: readonly SettingOutput[];
}

const SingleNotificationSettings = ({
  item: { kind, setting },
  settings,
}: SingleNotificationSettingsProps) => {
  const webPushSettingKey = getSettingFamilyKey(
    SettingFamily.WebPushNotification,
    kind,
  );
  const isWebEnabled =
    settings.find((setting) => setting.key === webPushSettingKey)?.value !==
    false;

  return (
    <div className="flex gap-2">
      <div className="flex-1">
        <h3>{setting.title}</h3>

        <p className="max-w-prose text-sm text-neutral-500">
          {setting.description || <>&nbsp;</>}
        </p>
      </div>

      <div className="flex w-16 flex-none items-center justify-center">
        <YesNoCheckbox
          key={`ONSITE_${kind}`}
          name={`ONSITE_${kind}`}
          aria-label={`On-site: ${setting.title}`}
          defaultChecked
          hideLabel
          disabled
        />
      </div>

      <div className="flex w-16 flex-none items-center justify-center">
        <SettingSwitch
          key={webPushSettingKey}
          settingKey={webPushSettingKey}
          aria-label={`Browser: ${setting.title}`}
          defaultChecked={isWebEnabled}
          hideLabel
        />
      </div>
    </div>
  );
};
