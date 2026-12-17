import { env } from "@/env";
import { AdminToolbar } from "@/modules/admin-toolbar/components/AdminToolbar";
import { getRequestActor } from "@/modules/application";
import { AppsContextProvider } from "@/modules/apps/components/AppsContext";
import { getAppDotBadgeCounts } from "@/modules/apps/utils/queries/getAppDotBadgeCounts";
import { getAppLinks } from "@/modules/apps/utils/queries/getAppLinks";
import { getCommandMenuEntries } from "@/modules/apps/utils/queries/getCommandMenuEntries";
import { getCreateEntries } from "@/modules/apps/utils/queries/getCreateEntries";
import { SessionProviderContainer } from "@/modules/auth/components/SessionProviderContainer";
import { requireAuthenticationPage } from "@/modules/auth/server";
import { isAdminModeActive } from "@/modules/auth/utils/isAdminModeActive";
import { BirthdayCitizensProvider } from "@/modules/citizen/components/BirthdayCitizensProvider";
import { CitizenAvatarsProvider } from "@/modules/citizen/components/CitizenAvatarsProvider";
import { getCitizenAvatarUrls } from "@/modules/citizen/queries/getCitizenAvatarUrls";
import { getCitizenIdsWithBirthdayToday } from "@/modules/citizen/queries/getCitizenIdsWithBirthdayToday";
import { CreateContextProvider } from "@/modules/common/components/CreateContext";
import { NewReleaseToast } from "@/modules/common/components/NewReleaseToast";
import { getFavoriteSubjectIds } from "@/modules/favorites/queries/getFavoriteSubjectIds";
import { OnSiteNotificationsProvider } from "@/modules/notifications/components/OnSiteNotificationsProvider";
import { getUnreadOnSiteNotificationCount } from "@/modules/notifications/utils/queries/getUnreadOnSiteNotificationCount";
import { isMyInboxAutoOpenEnabled } from "@/modules/notifications/utils/queries/isMyInboxAutoOpenEnabled";
import { OnboardingPopoverOpener } from "@/modules/onboarding/components/OnboardingPopoverOpener";
import { OnboardingProvider } from "@/modules/onboarding/components/OnboardingProvider";
import { OnboardingTour } from "@/modules/onboarding/components/OnboardingTour";
import { getOnboardingState } from "@/modules/onboarding/utils/queries/getOnboardingState";
import { ChannelsProvider } from "@/modules/pusher/components/ChannelsContext";
import { BrowserRuntimeProvider } from "@/modules/remote-control-program/runtime/BrowserRuntimeProvider";
import { RolesContextProvider } from "@/modules/roles/components/RolesContext";
import {
  getVisibleRoles,
  getVisibleRoleTags,
} from "@/modules/roles/utils/getRoles";
import { SeasonalViewportLayer } from "@/modules/seasonal-events/components/SeasonalViewportLayer";
import { getActiveSeasonalTheme } from "@/modules/seasonal-events/queries/getActiveSeasonalTheme";
import { getSeasonalThemeRootProps } from "@/modules/seasonal-events/utils/getSeasonalThemeRootProps";
import { CmdKProvider } from "@/modules/shell/components/CmdK/CmdKContext";
import { MobileActionBarLoader } from "@/modules/shell/components/Sidebar/MobileActionBarLoader";
import { SkipToContentLink } from "@/modules/shell/components/SkipToContentLink";
import { TopBar } from "@/modules/shell/components/TopBar";
import { TRPCReactProvider } from "@/trpc/react";
import { canUseRemoteControlProgram } from "@sam-monorepo/application";
import { FavoriteSubject } from "@sam-monorepo/domain";
import { NextIntlClientProvider } from "next-intl";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { Suspense } from "react";

export default async function AppLayout({ children }: LayoutProps<"/app">) {
  const [
    authentication,
    apps,
    favoriteAppKeys,
    visibleRoles,
    visibleRoleTags,
    unreadOnSiteNotificationCount,
    inboxAutoOpenEnabled,
    commandMenuEntries,
    createEntries,
    onboardingState,
    birthdayCitizenIds,
    citizenAvatarUrls,
    seasonalTheme,
    appDotBadgeCounts,
    actor,
  ] = await Promise.all([
    requireAuthenticationPage(),
    getAppLinks(),
    getFavoriteSubjectIds(FavoriteSubject.App),
    getVisibleRoles(),
    getVisibleRoleTags(),
    getUnreadOnSiteNotificationCount(),
    isMyInboxAutoOpenEnabled(),
    getCommandMenuEntries(),
    getCreateEntries(),
    getOnboardingState(),
    getCitizenIdsWithBirthdayToday(),
    getCitizenAvatarUrls(),
    getActiveSeasonalTheme(),
    getAppDotBadgeCounts(),
    getRequestActor(),
  ]);

  const adminModeActive = await isAdminModeActive(authentication.session);

  const seasonalThemeRootProps = getSeasonalThemeRootProps(
    seasonalTheme,
    "min-h-dvh background-primary",
  );

  // Each citizen has an own browser runtime, also in a shared browser profile
  const runtimeCitizenId = canUseRemoteControlProgram(actor)
    ? (actor.citizen?.id ?? null)
    : null;

  return (
    <SessionProviderContainer
      session={authentication.session}
      adminModeActive={adminModeActive}
    >
      <NuqsAdapter>
        <TRPCReactProvider>
          <ChannelsProvider
            userId={authentication.session.user.id}
            appKey={env.PUSHER_CHANNELS_APP_KEY}
            host={env.PUSHER_CHANNELS_HOST}
            port={env.PUSHER_CHANNELS_PORT}
            securePort={env.PUSHER_CHANNELS_SECURE_PORT}
          >
            <NextIntlClientProvider>
              <RolesContextProvider roles={visibleRoles} tags={visibleRoleTags}>
                <BirthdayCitizensProvider citizenIds={birthdayCitizenIds}>
                  <CitizenAvatarsProvider avatarUrls={citizenAvatarUrls}>
                    <BrowserRuntimeProvider
                      citizenId={runtimeCitizenId}
                      runtimeVersion={String(
                        env.RELEASE_NUMBER ?? "development",
                      )}
                    >
                      <div {...seasonalThemeRootProps}>
                        <SkipToContentLink />

                        <AppsContextProvider
                          apps={apps}
                          appDotBadgeCounts={appDotBadgeCounts}
                          favoriteAppKeys={[...favoriteAppKeys]}
                        >
                          <OnSiteNotificationsProvider
                            initialUnreadCount={unreadOnSiteNotificationCount}
                            isInboxAutoOpenEnabled={inboxAutoOpenEnabled}
                          >
                            <OnboardingProvider initialState={onboardingState}>
                              <CreateContextProvider
                                forms={createEntries.forms}
                                links={createEntries.links}
                              >
                                <CmdKProvider appEntries={commandMenuEntries}>
                                  <TopBar />
                                  <MobileActionBarLoader />
                                </CmdKProvider>

                                {/*
                                 * The heights of the bars of the shell repeat in
                                 * the DefaultLayout and its Navigation, the
                                 * IframeLayout, the SidebarLayout, the Tile, the
                                 * scroll padding of the root layout and the
                                 * drawings of Halloween.
                                 */}
                                <div className="min-h-dvh pt-12 pb-16 lg:pt-28 lg:pb-0">
                                  {children}
                                </div>

                                <SeasonalViewportLayer />

                                <OnboardingTour />

                                <Suspense>
                                  <OnboardingPopoverOpener />
                                </Suspense>
                              </CreateContextProvider>
                            </OnboardingProvider>
                          </OnSiteNotificationsProvider>
                        </AppsContextProvider>
                      </div>
                    </BrowserRuntimeProvider>

                    <AdminToolbar />

                    <NewReleaseToast />
                  </CitizenAvatarsProvider>
                </BirthdayCitizensProvider>
              </RolesContextProvider>
            </NextIntlClientProvider>
          </ChannelsProvider>
        </TRPCReactProvider>
      </NuqsAdapter>
    </SessionProviderContainer>
  );
}
