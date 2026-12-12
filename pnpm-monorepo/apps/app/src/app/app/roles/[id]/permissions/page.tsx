import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { PermissionsTab } from "@/modules/roles/components/PermissionsTab";
import { getRoleById } from "@/modules/roles/queries/getRoleById";
import { getRoles } from "@/modules/roles/queries/getRoles";
import { getAllClassificationLevels } from "@/modules/spynet/queries/getAllClassificationLevels";
import { getAllNoteTypes } from "@/modules/spynet/queries/getAllNoteTypes";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = {
  title: "Berechtigungen",
};

export default async function Page({
  params,
}: PageProps<"/app/roles/[id]/permissions">) {
  const authentication = await authorizeAppPage(
    AppId.Iam,
    "/app/roles/[id]/permissions",
  );
  await authentication.authorizePage("role", "manage");

  const roleId = (await params).id;
  const role = await getRoleById(roleId);
  if (!role) notFound();

  const [allRoles, noteTypes, classificationLevels] = await Promise.all([
    getRoles(),
    getAllNoteTypes(),
    getAllClassificationLevels(),
  ]);

  return (
    <PermissionsTab
      role={role}
      allRoles={allRoles}
      noteTypes={noteTypes}
      classificationLevels={classificationLevels}
    />
  );
}
