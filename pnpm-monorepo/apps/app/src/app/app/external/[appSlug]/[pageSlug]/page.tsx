import { requireAuthenticationPage } from "@/modules/auth/server";
import { generateMetadataWithTryCatch } from "@/modules/common/utils/generateMetadataWithTryCatch";
import { ExternalAppFrame } from "@/modules/external-apps/components/ExternalAppFrame";
import { getExternalAppBySlug } from "@/modules/external-apps/queries/getExternalAppBySlug";
import { notFound } from "next/navigation";

const requireAppPage = async (
  params: PageProps<"/app/external/[appSlug]/[pageSlug]">["params"],
) => {
  const { appSlug, pageSlug } = await params;
  const app = await getExternalAppBySlug(appSlug);
  const page = app?.iframe.pages.find(({ slug }) => slug === pageSlug);
  if (!app || !page) notFound();

  return { app, page };
};

export const generateMetadata = generateMetadataWithTryCatch(
  async (props: PageProps<"/app/external/[appSlug]/[pageSlug]">) => {
    const { app, page } = await requireAppPage(props.params);

    return {
      title: `${page.title} - ${app.name}`,
      description: app.description ?? undefined,
    };
  },
);

export default async function Page({
  params,
}: PageProps<"/app/external/[appSlug]/[pageSlug]">) {
  const { session } = await requireAuthenticationPage(
    "/app/external/[appSlug]/[pageSlug]",
  );

  const { app, page } = await requireAppPage(params);

  return (
    <ExternalAppFrame
      title={`${page.title} - ${app.name}`}
      url={page.url}
      iframe={app.iframe}
      session={session}
    />
  );
}
