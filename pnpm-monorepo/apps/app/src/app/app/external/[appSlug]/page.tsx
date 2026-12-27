import { requireAuthenticationPage } from "@/modules/auth/server";
import { generateMetadataWithTryCatch } from "@/modules/common/utils/generateMetadataWithTryCatch";
import { ExternalAppFrame } from "@/modules/external-apps/components/ExternalAppFrame";
import { getExternalAppBySlug } from "@/modules/external-apps/queries/getExternalAppBySlug";
import { notFound } from "next/navigation";

export const generateMetadata = generateMetadataWithTryCatch(
  async (props: PageProps<"/app/external/[appSlug]">) => {
    const { appSlug } = await props.params;
    const app = await getExternalAppBySlug(appSlug);
    if (!app) notFound();

    return {
      title: app.name,
      description: app.description ?? undefined,
    };
  },
);

export default async function Page({
  params,
}: PageProps<"/app/external/[appSlug]">) {
  const { session } = await requireAuthenticationPage(
    "/app/external/[appSlug]",
  );

  const { appSlug } = await params;
  const app = await getExternalAppBySlug(appSlug);
  const startPage = app?.iframe.pages.at(0);
  if (!app || !startPage) notFound();

  return (
    <ExternalAppFrame
      title={app.name}
      url={startPage.url}
      iframe={app.iframe}
      session={session}
    />
  );
}
