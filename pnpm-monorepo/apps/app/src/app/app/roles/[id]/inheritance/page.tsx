import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { Note } from "@/modules/common/components/Note";
import { Tile } from "@/modules/common/components/Tile";
import { InheritanceDirection } from "@/modules/roles/components/InheritanceDirection";
import { InheritanceForm } from "@/modules/roles/components/InheritanceForm";
import { getRoleById } from "@/modules/roles/queries/getRoleById";
import { getRoles } from "@/modules/roles/queries/getRoles";
import { AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = {
  title: "Vererbungen",
};

export default async function Page({
  params,
}: PageProps<"/app/roles/[id]/inheritance">) {
  const authentication = await authorizeAppPage(
    AppId.Iam,
    "/app/roles/[id]/inheritance",
  );
  await authentication.authorizePage("role", "manage");

  const roleId = (await params).id;
  const role = await getRoleById(roleId);
  if (!role) notFound();

  const roles = await getRoles();
  const otherRoles = roles
    .filter((otherRole) => otherRole.id !== role.id)
    .toSorted((first, second) => first.name.localeCompare(second.name));

  const roleName = <span className="text-white">{role.name}</span>;

  return (
    <>
      <div className="grid gap-2 lg:grid-cols-2">
        <Tile
          heading="Erbt von"
          subheading={<>{roleName} erhält alle Berechtigungen dieser Rollen.</>}
        >
          <InheritanceForm
            roleId={role.id}
            direction={InheritanceDirection.Inherits}
            defaultValue={role.inherits.map(
              (inheritedRole) => inheritedRole.id,
            )}
            roles={otherRoles}
          />
        </Tile>

        <Tile
          heading="Vererbt an"
          subheading={
            <>Diese Rollen erhalten alle Berechtigungen von {roleName}.</>
          }
        >
          <InheritanceForm
            roleId={role.id}
            direction={InheritanceDirection.InheritedBy}
            defaultValue={role.inheritedBy.map(
              (inheritingRole) => inheritingRole.id,
            )}
            roles={otherRoles}
          />
        </Tile>
      </div>

      <Note
        message="Verschachtelte Vererbungen werden nicht berücksichtigt. Im Karrieresystem gelten geerbte Rollen ebenfalls als freigeschaltet."
        className="mt-2"
      />
    </>
  );
}
