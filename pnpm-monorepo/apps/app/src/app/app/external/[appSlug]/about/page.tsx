import { requireAuthenticationPage } from "@/modules/auth/server";
import { CitizenLink } from "@/modules/common/components/CitizenLink";
import { MaxWidthContent } from "@/modules/common/components/layouts/MaxWidthContent";
import { Link } from "@/modules/common/components/Link";
import { RichText } from "@/modules/common/components/RichText";
import { generateMetadataWithTryCatch } from "@/modules/common/utils/generateMetadataWithTryCatch";
import { getExternalAppBySlug } from "@/modules/external-apps/queries/getExternalAppBySlug";
import { getWikiPageLinkTarget } from "@/modules/wiki/queries/getWikiPageLinkTarget";
import { WikiPageLinkKey } from "@sam-monorepo/domain";
import { notFound } from "next/navigation";

export const generateMetadata = generateMetadataWithTryCatch(
  async (props: PageProps<"/app/external/[appSlug]/about">) => {
    const { appSlug } = await props.params;
    const app = await getExternalAppBySlug(appSlug);
    if (!app) notFound();

    return {
      title: `Über diese App - ${app.name}`,
      description: app.description ?? undefined,
    };
  },
);

export default async function Page({
  params,
}: PageProps<"/app/external/[appSlug]/about">) {
  await requireAuthenticationPage("/app/external/[appSlug]/about");

  const { appSlug } = await params;
  const [app, supportTarget] = await Promise.all([
    getExternalAppBySlug(appSlug),
    getWikiPageLinkTarget(WikiPageLinkKey.Support),
  ]);
  if (!app) notFound();

  return (
    <MaxWidthContent maxWidth="prose">
      <section className="rounded-primary bg-secondary p-4">
        <h1 className="sr-only">Über diese App</h1>

        <RichText>
          <h2>Externe App</h2>

          <p>
            Diese App wird außerhalb des SAM entwickelt und betrieben. Das SAM
            hat keinen Einfluss auf die Funktionalität oder Korrektheit der
            Inhalte.
          </p>

          <p>
            Bei Fragen oder Problemen, melde dich bei dem verantwortlichen Team.
          </p>

          <p>
            Wenn das Team nicht weiterhelfen kann, melde dich im Zweifel beim
            Support des SAM
            {supportTarget && (
              <>
                {" "}
                (siehe <Link href={supportTarget.href}>Support</Link>)
              </>
            )}
            .
          </p>

          {app.team.length > 0 && (
            <>
              <h2>Verantwortliche</h2>

              <ul>
                {app.team.map((citizen) => (
                  <li key={citizen.id}>
                    <CitizenLink citizen={citizen} />
                  </li>
                ))}
              </ul>
            </>
          )}
        </RichText>
      </section>
    </MaxWidthContent>
  );
}
