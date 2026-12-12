import { AppLayout } from "@/modules/apps/components/AppLayout";
import { getAppMetadata } from "@/modules/apps/utils/getAppMetadata";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";

export const metadata: Metadata = getAppMetadata(AppId.DogfightTrainer);

export default function Layout({
  children,
}: LayoutProps<"/app/dogfight-trainer">) {
  return <AppLayout appId={AppId.DogfightTrainer}>{children}</AppLayout>;
}
