import { getExternalAppBySlug } from "@/modules/apps/utils/queries/getExternalAppBySlug";
import type { ExternalAppDefinition } from "@/modules/apps/utils/types";
import { requireAuthenticationPage } from "@/modules/auth/server";
import { IframeLayout } from "@/modules/common/components/layouts/IframeLayout";
import { generateMetadataWithTryCatch } from "@/modules/common/utils/generateMetadataWithTryCatch";
import { resolveEmbedUrl } from "@/modules/embed-authentication/utils/resolveEmbedUrl";
import { notFound } from "next/navigation";

const findAppPage = (app: ExternalAppDefinition, pageSlug: string[]) => {
  if (app.pages.length <= 0) return null;

  const currentPageSlug = pageSlug.join("/");
  const page = app.pages
    .filter((page) => "slug" in page)
    .find((page) => page.slug === currentPageSlug);

  if (!page) return null;

  return page;
};

export const generateMetadata = generateMetadataWithTryCatch(
  async (props: PageProps<"/app/external/[appSlug]/[...pageSlug]">) => {
    const { appSlug, pageSlug } = await props.params;
    const app = await getExternalAppBySlug(appSlug);
    if (!app) notFound();

    const page = findAppPage(app, pageSlug);
    if (!page) notFound();

    return {
      title: `${page.title} - ${app.name}`,
      description: app.description || undefined,
    };
  },
);

export default async function Page({
  params,
}: PageProps<"/app/external/[appSlug]/[...pageSlug]">) {
  const { session } = await requireAuthenticationPage(
    "/app/external/[appSlug]/[...pageSlug]",
  );

  const { appSlug, pageSlug } = await params;
  const app = await getExternalAppBySlug(appSlug);
  if (!app) notFound();

  if (pageSlug.length <= 0) notFound();

  const page = findAppPage(app, pageSlug);
  if (!page) notFound();

  if (
    !("iframeUrl" in page) ||
    !page.iframeUrl ||
    typeof page.iframeUrl !== "string"
  )
    notFound();

  return (
    <IframeLayout
      title={`${page.title} - ${app.name}`}
      src={await resolveEmbedUrl(
        page.iframeUrl,
        session,
        app.embedAuthentication,
      )}
      iframeProps={{
        sandbox:
          app.iframeSandbox ||
          "allow-scripts allow-same-origin allow-forms allow-downloads",
        allow: app.iframeAllow,
      }}
    />
  );
}
