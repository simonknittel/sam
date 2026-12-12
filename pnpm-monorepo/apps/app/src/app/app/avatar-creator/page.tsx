import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { AvatarCreatorClient } from "@/modules/avatar-creator/components/AvatarCreatorClient";
import { AppId } from "@sam-monorepo/domain";

export default async function Page() {
  await authorizeAppPage(AppId.AvatarCreator, "/app/avatar-creator");

  return <AvatarCreatorClient />;
}
