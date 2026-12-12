import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { CitizenNavigation } from "@/modules/citizen/components/CitizenNavigation";
import { getCitizenById } from "@/modules/citizen/queries/getCitizenById";
import { MaxWidthContent } from "@/modules/common/components/layouts/MaxWidthContent";
import { Link } from "@/modules/common/components/Link";
import { AppId } from "@sam-monorepo/domain";
import { notFound } from "next/navigation";

export default async function Layout({
  children,
  params,
}: LayoutProps<"/app/spynet/citizen/[id]">) {
  const authentication = await authorizeAppPage(
    AppId.Spynet,
    "/app/spynet/citizen/[id]",
  );
  await authentication.authorizePage("citizen", "read");

  const citizen = await getCitizenById((await params).id);
  if (!citizen) notFound();

  return (
    <MaxWidthContent>
      <div className="flex gap-2 text-xl font-bold">
        <Link
          href="/app/spynet"
          className="flex items-center gap-1 text-neutral-500 hover:text-neutral-300"
        >
          &lt; Spynet
        </Link>

        <span className="text-neutral-500">/</span>

        <span className="flex items-center gap-1 text-neutral-500">
          Citizen
        </span>

        <span className="text-neutral-500">/</span>

        <h1 className="truncate" title={citizen.handle || citizen.id}>
          {citizen.handle || citizen.id}
        </h1>
      </div>

      <CitizenNavigation citizenId={citizen.id} className="mt-2 mb-4" />
      {children}
    </MaxWidthContent>
  );
}
