import { requireAuthenticationPage } from "@/modules/auth/server";
import { DefaultLayout } from "@/modules/common/components/layouts/DefaultLayout";
import type { Page } from "@/modules/common/components/layouts/DefaultLayout/Navigation";
import { getExternalAppBySlug } from "@/modules/external-apps/queries/getExternalAppBySlug";
import { getExternalAppHref } from "@/modules/external-apps/utils/externalAppHref";
import { EXTERNAL_APP_ABOUT_PAGE_SLUG } from "@sam-monorepo/domain";
import { notFound } from "next/navigation";
import { FaInfoCircle } from "react-icons/fa";

export default async function Layout({
  children,
  params,
}: LayoutProps<"/app/external/[appSlug]">) {
  await requireAuthenticationPage("/app/external/[appSlug]");

  const { appSlug } = await params;
  const app = await getExternalAppBySlug(appSlug);
  if (!app) notFound();

  const { pages } = app.iframe;
  const tabs: Page[] = [
    // The title of the layout links to a start page without other pages
    ...(pages.length > 1 ? pages : []).map((page) => ({
      title: page.title,
      url: getExternalAppHref(app.slug, page.slug),
    })),
    {
      title: "Über diese App",
      url: getExternalAppHref(app.slug, EXTERNAL_APP_ABOUT_PAGE_SLUG),
      icon: <FaInfoCircle />,
    },
  ];

  return (
    <DefaultLayout
      title={app.name}
      pages={tabs}
      href={getExternalAppHref(app.slug)}
    >
      {children}
    </DefaultLayout>
  );
}
