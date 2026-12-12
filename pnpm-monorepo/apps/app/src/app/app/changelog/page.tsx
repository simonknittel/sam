import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { getChangelogQuarters } from "@/modules/changelog/queries/getChangelogQuarters";
import { AppId } from "@sam-monorepo/domain";
import { notFound, redirect } from "next/navigation";

export default async function Page() {
  await authorizeAppPage(AppId.Changelog, "/app/changelog");

  const quarters = await getChangelogQuarters();
  const latestQuarter = quarters[0];
  if (!latestQuarter) notFound();

  redirect(`/app/changelog/${latestQuarter.slug}`);
}
