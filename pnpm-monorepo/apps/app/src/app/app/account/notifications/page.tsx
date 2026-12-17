import { env } from "@/env";
import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { InboxAutoOpenSetting } from "@/modules/notifications/components/InboxAutoOpenSetting";
import { NotificationSettings } from "@/modules/notifications/components/NotificationSettings";
import { WebPushBrowserProvider } from "@/modules/notifications/components/WebPushBrowserProvider";
import { WebPushSubscriberClient } from "@/modules/notifications/components/WebPushSubscriberClient";
import { WebPushSubscriptionsTable } from "@/modules/notifications/components/WebPushSubscriptionsTable";
import { getMyWebPushSubscriptions } from "@/modules/notifications/utils/queries/getMyWebPushSubscriptions";
import { isMyInboxAutoOpenEnabled } from "@/modules/notifications/utils/queries/isMyInboxAutoOpenEnabled";
import { getMySettingSwitches } from "@/modules/settings/queries/getMySettingSwitches";
import { AppId, SettingFamily } from "@sam-monorepo/domain";
import { type Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = {
  title: "Benachrichtigungen",
};

export default async function Page() {
  const authentication = await authorizeAppPage(
    AppId.Account,
    "/app/account/notifications",
  );
  if (!authentication.session.entity) notFound();

  const [myNotificationSettings, myWebPushSubscriptions, inboxAutoOpenEnabled] =
    await Promise.all([
      getMySettingSwitches(SettingFamily.WebPushNotification),
      getMyWebPushSubscriptions(),
      isMyInboxAutoOpenEnabled(),
    ]);
  return (
    <div className="flex flex-col gap-4">
      <InboxAutoOpenSetting isEnabled={inboxAutoOpenEnabled} />

      <WebPushBrowserProvider
        subscriptions={myWebPushSubscriptions.map(({ id, endpoint }) => ({
          id,
          endpoint,
        }))}
        publicVapidKey={env.PUBLIC_VAPID_KEY}
      >
        <WebPushSubscriberClient />

        <WebPushSubscriptionsTable subscriptions={myWebPushSubscriptions} />
      </WebPushBrowserProvider>

      <NotificationSettings settings={myNotificationSettings} />

      <section className="flex justify-center">
        <p className="max-w-prose text-center text-xs text-neutral-500">
          Hättest du gerne für weitere Aktionen Benachrichtigungen? Melde dich
          bei uns und wir binden zusätzliche Benachrichtigungen ein.
        </p>
      </section>
    </div>
  );
}
