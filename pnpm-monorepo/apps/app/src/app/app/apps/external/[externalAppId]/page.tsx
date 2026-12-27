import { requireAuthenticationPage } from "@/modules/auth/server";
import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import { TableOfContents } from "@/modules/common/components/layouts/SidebarLayout/TableOfContents";
import { Link } from "@/modules/common/components/Link";
import { generateMetadataWithTryCatch } from "@/modules/common/utils/generateMetadataWithTryCatch";
import { DeleteExternalAppTile } from "@/modules/external-apps/components/DeleteExternalAppTile";
import { ExternalAppDescriptionTile } from "@/modules/external-apps/components/ExternalAppDescriptionTile";
import { ExternalAppDetailsTile } from "@/modules/external-apps/components/ExternalAppDetailsTile";
import { ExternalAppIframeTile } from "@/modules/external-apps/components/ExternalAppIframeTile";
import { ExternalAppImageTile } from "@/modules/external-apps/components/ExternalAppImageTile";
import { ExternalAppTeamTile } from "@/modules/external-apps/components/ExternalAppTeamTile";
import { ExternalAppTokenTile } from "@/modules/external-apps/components/ExternalAppTokenTile";
import { ExternalAppVisibilityTile } from "@/modules/external-apps/components/ExternalAppVisibilityTile";
import { getEditableExternalApp } from "@/modules/external-apps/queries/getEditableExternalApps";
import {
  EXTERNAL_APP_ADMINISTRATION_HREF,
  getExternalAppHref,
} from "@/modules/external-apps/utils/externalAppHref";
import { EXTERNAL_APP_SECTIONS } from "@/modules/external-apps/utils/externalAppSections";
import { notFound } from "next/navigation";
import { FaListUl } from "react-icons/fa";

/**
 * A form starts again when its saved values change. Thus after a refresh it
 * never shows values that a different user changed in the meantime.
 */
const getTileKey = (...savedValues: readonly unknown[]) =>
  JSON.stringify(savedValues);

export const generateMetadata = generateMetadataWithTryCatch(
  async (props: PageProps<"/app/apps/external/[externalAppId]">) => {
    await requireAuthenticationPage("/app/apps/external/[externalAppId]");

    const app = await getEditableExternalApp(
      (await props.params).externalAppId,
    );
    if (!app) notFound();

    return { title: app.name };
  },
);

export default async function Page({
  params,
}: PageProps<"/app/apps/external/[externalAppId]">) {
  await requireAuthenticationPage("/app/apps/external/[externalAppId]");

  const app = await getEditableExternalApp((await params).externalAppId);
  if (!app) notFound();

  return (
    <>
      <div className="flex items-center gap-2 text-xl font-bold">
        <Link
          href={EXTERNAL_APP_ADMINISTRATION_HREF}
          className="flex-none rounded-secondary text-neutral-500 outline-offset-2 outline-interaction-700 hover:text-neutral-300 focus-visible:text-neutral-300 focus-visible:outline-2 active:text-neutral-400"
        >
          Externe Apps
        </Link>

        <span className="text-neutral-500">/</span>

        <p className="truncate" title={app.name}>
          {app.name}
        </p>

        {app.iframe && (
          <Button2
            as={Link}
            href={getExternalAppHref(app.slug)}
            variant={Button2Variant.Secondary}
            className="ml-auto flex-none"
          >
            Öffnen
          </Button2>
        )}
      </div>

      <SidebarLayout
        className="mt-4"
        sidebar={
          <TableOfContents
            items={[
              EXTERNAL_APP_SECTIONS.details,
              EXTERNAL_APP_SECTIONS.image,
              ...(app.canManage
                ? [
                    EXTERNAL_APP_SECTIONS.visibility,
                    EXTERNAL_APP_SECTIONS.team,
                    EXTERNAL_APP_SECTIONS.iframe,
                    ...(app.iframe ? [EXTERNAL_APP_SECTIONS.token] : []),
                    EXTERNAL_APP_SECTIONS.dangerZone,
                  ]
                : []),
            ]}
          />
        }
        mobileToggleLabel="Inhalt"
        mobileToggleIcon={<FaListUl />}
        isSticky
        childrenContainerClassName="flex flex-col gap-2"
      >
        {app.canManage ? (
          <ExternalAppDetailsTile
            key={getTileKey(
              app.name,
              app.slug,
              app.description,
              app.icon,
              app.tags,
              app.isFeatured,
              app.isPublished,
            )}
            app={app}
          />
        ) : (
          <ExternalAppDescriptionTile
            key={getTileKey(app.description)}
            app={app}
          />
        )}

        <ExternalAppImageTile app={app} />

        {app.canManage && (
          <>
            <ExternalAppVisibilityTile
              key={getTileKey(app.visibility)}
              app={app}
            />
            <ExternalAppTeamTile key={getTileKey(app.team)} app={app} />
            <ExternalAppIframeTile
              key={getTileKey(
                app.iframe?.allow,
                app.iframe?.sandbox,
                app.iframe?.pages,
              )}
              app={app}
            />
            {app.iframe && (
              <ExternalAppTokenTile
                key={getTileKey(app.iframe.token)}
                externalAppId={app.id}
                token={app.iframe.token}
              />
            )}
            <DeleteExternalAppTile app={app} />
          </>
        )}
      </SidebarLayout>
    </>
  );
}
