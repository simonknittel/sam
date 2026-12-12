import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { EventTemplateNavigation } from "@/modules/event-templates/components/EventTemplateNavigation";
import { getEventTemplateById } from "@/modules/event-templates/queries/getEventTemplateById";
import { AppId } from "@sam-monorepo/domain";
import { notFound } from "next/navigation";

export default async function Layout({
  children,
  params,
}: LayoutProps<"/app/events/templates/[templateId]">) {
  await authorizeAppPage(AppId.Events, "/app/events/templates/[templateId]");

  const { templateId } = await params;
  /** Invisible and nonexistent templates are indistinguishable */
  const context = await getEventTemplateById(templateId);
  if (!context) notFound();

  return (
    <>
      <p className="font-mono text-xl font-bold uppercase">
        <span className="text-neutral-500">Event-Vorlage //</span>{" "}
        <span>{context.template.name}</span>
      </p>

      <EventTemplateNavigation
        templateId={templateId}
        showsSharing={
          context.permissions.canChangeAccess ||
          (context.permissions.canTransferOwner &&
            context.template.deletedAt === null)
        }
        className="my-4"
      />

      {children}
    </>
  );
}
