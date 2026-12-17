import { env } from "@/env";
import { getUnleashFlag } from "@/modules/common/utils/getUnleashFlag";
import { UNLEASH_FLAG } from "@/modules/common/utils/UNLEASH_FLAG";
import { GameLoader } from "@/modules/dogfight-trainer/components/GameLoader";
import { log } from "@/modules/logging";
import { type Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

export const metadata: Metadata = {
  title: "Dogfight Trainer",
};

/**
 * Public on purpose: the game is a static build that loads no data of SAM,
 * and the feature flag turns the page on or off for each visitor.
 */
export default async function Page() {
  if (!(await getUnleashFlag(UNLEASH_FLAG.EnableCareBearShooter)))
    redirect("/");

  const buildUrl = env.CARE_BEAR_SHOOTER_BUILD_URL;
  if (!buildUrl) {
    log.info("Missing environment variables for Care Bear Shooter");
    notFound();
  }

  return (
    <main className="relative flex min-h-dvh items-center justify-center background-primary">
      <Suspense fallback={<>Loading ...</>}>
        <GameLoader buildUrl={buildUrl} />
      </Suspense>
    </main>
  );
}
