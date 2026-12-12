import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { IframeLayout } from "@/modules/common/components/layouts/IframeLayout";
import { AppId } from "@sam-monorepo/domain";

export default async function Page() {
  await authorizeAppPage(AppId.DogfightTrainer, "/app/dogfight-trainer");

  return <IframeLayout src="/dogfight-trainer" title="Dogfight Trainer" />;
}
