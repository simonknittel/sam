import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { CalendarTile } from "@/modules/calendar/components/CalendarTile";
import { CalendarTileSkeleton } from "@/modules/calendar/components/CalendarTileSkeleton";
import { ProfileTile } from "@/modules/citizen/components/ProfileTile";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { ErrorBoundary } from "@/modules/common/components/SuspenseWithErrorBoundaryTile/ErrorBoundary";
import { DashboardFooter } from "@/modules/dashboard/components/DashboardFooter";
import { DashboardGreetingBanner } from "@/modules/dashboard/components/DashboardGreetingBanner";
import { SeasonalProfileTileSlot } from "@/modules/seasonal-events/components/SeasonalProfileTileSlot";
import { TasksDashboardTile } from "@/modules/tasks/components/DashboardTile";
import { NewTasksDashboardTile } from "@/modules/tasks/components/NewTasksDashboardTile";
import { WikiDashboardPageTile } from "@/modules/wiki/components/WikiDashboardPageTile";
import { AppId } from "@sam-monorepo/domain";
import { forbidden } from "next/navigation";
import { Suspense } from "react";

export default async function Page() {
  const authentication = await authorizeAppPage(
    AppId.Dashboard,
    "/app/dashboard",
  );
  if (!authentication.session.entity) forbidden();

  const canTaskRead = await authentication.authorize("task", "read");

  return (
    <div className="flex flex-col gap-6">
      <DashboardGreetingBanner />

      {/* The tiles keep their own container, thus the banner above them
      cannot change their layout. */}
      <div className="@container/main flex flex-row flex-wrap justify-center gap-6">
        <div className="flex w-100 flex-none flex-col gap-6 @7xl/main:max-w-none @7xl/main:flex-1">
          {/* For everybody: the seasonal entries need no permission */}
          <ErrorBoundary>
            <Suspense fallback={<CalendarTileSkeleton />}>
              <CalendarTile className="@container/events" />
            </Suspense>
          </ErrorBoundary>
        </div>

        <div className="flex w-100 flex-none flex-col gap-6">
          {canTaskRead && (
            <>
              {/* An outage of the API service must not break the page */}
              <ErrorBoundary>
                <Suspense>
                  <TasksDashboardTile />
                </Suspense>
              </ErrorBoundary>
              <NewTasksDashboardTile />
            </>
          )}

          <section className="flex flex-none flex-col gap-0.5">
            <h2 className="mb-2 self-start font-mono text-lg text-white/60 uppercase">
              Mein Profil
            </h2>

            <div className="relative">
              <SuspenseWithErrorBoundaryTile>
                <ProfileTile citizenId={authentication.session.entity.id} />
              </SuspenseWithErrorBoundaryTile>

              <SeasonalProfileTileSlot />
            </div>
          </section>

          <SuspenseWithErrorBoundaryTile>
            <WikiDashboardPageTile />
          </SuspenseWithErrorBoundaryTile>
        </div>
      </div>

      <DashboardFooter />
    </div>
  );
}
