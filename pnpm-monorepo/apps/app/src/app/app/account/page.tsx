import { redirectToFirstAppTab } from "@/modules/apps/utils/redirectToFirstAppTab";
import { AppId } from "@sam-monorepo/domain";

export default async function Page() {
  await redirectToFirstAppTab(AppId.Account, "/app/account");
}
