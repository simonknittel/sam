import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { TimezonesClientLoader } from "@/modules/timezones/components/TimezonesClientLoader";
import { AppId } from "@sam-monorepo/domain";

export default async function Page() {
  await authorizeAppPage(AppId.Timezones, "/app/timezones");

  return <TimezonesClientLoader />;
}
