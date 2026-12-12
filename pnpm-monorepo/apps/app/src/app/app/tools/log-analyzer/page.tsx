import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { getUnleashFlag } from "@/modules/common/utils/getUnleashFlag";
import { UNLEASH_FLAG } from "@/modules/common/utils/UNLEASH_FLAG";
import { BundleLoader } from "@/modules/log-analyzer/components/BundleLoader";
import { LogAnalyzerGuide } from "@/modules/log-analyzer/components/LogAnalyzerGuide";
import { AppId } from "@sam-monorepo/domain";

/**
 * The access rule of the app also needs the Remote Control Program, also for
 * the own log (decision 24 of `docs/architecture/remote-control-program/README.md`). It
 * also refuses an admin who assumes the user.
 */
export default async function Page() {
  await authorizeAppPage(AppId.LogAnalyzer, "/app/tools/log-analyzer");

  const crashLogAnalyzer = await getUnleashFlag(UNLEASH_FLAG.CrashLogAnalyzer);

  return (
    <>
      {/* The guide is outside of the error boundary, thus it also shows
          while the Log Analyzer fails */}
      <LogAnalyzerGuide className="mb-4" />

      <SuspenseWithErrorBoundaryTile>
        <BundleLoader crashLogAnalyzer={crashLogAnalyzer} />
      </SuspenseWithErrorBoundaryTile>
    </>
  );
}
