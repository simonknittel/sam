import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { toTemplateContainer } from "@/modules/events/utils/eventContainer";
import { EventWikiPageContent } from "@/modules/wiki/components/EventWikiPageContent";
import { getEventWikiContext } from "@/modules/wiki/queries/getEventWikiContext";
import {
  getAccessibleWikiPage,
  WikiPageAccessTier,
} from "@sam-monorepo/application";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = {
  title: "Briefing",
};

export default async function Page({
  params,
}: PageProps<"/app/events/templates/[templateId]/briefing">) {
  await authorizeAppPage(
    AppId.Events,
    "/app/events/templates/[templateId]/briefing",
  );

  const { templateId } = await params;
  const context = await getEventWikiContext(toTemplateContainer(templateId));
  if (!context) notFound();

  const page = getAccessibleWikiPage(
    context,
    context.rootPage?.id,
    WikiPageAccessTier.Read,
  );
  if (!page) notFound();
  const permissions = context.permissions.get(page.id);
  if (!permissions) notFound();

  return (
    <SuspenseWithErrorBoundaryTile>
      <EventWikiPageContent
        context={context}
        page={page}
        permissions={permissions}
      />
    </SuspenseWithErrorBoundaryTile>
  );
}
