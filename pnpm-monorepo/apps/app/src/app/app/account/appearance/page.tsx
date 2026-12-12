import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SeasonalThemeSettings } from "@/modules/seasonal-events/components/SeasonalThemeSettings";
import { AppId } from "@sam-monorepo/domain";
import { type Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = {
  title: "Darstellung",
};

export default async function Page() {
  const authentication = await authorizeAppPage(
    AppId.Account,
    "/app/account/appearance",
  );
  if (!authentication.session.entity) notFound();

  return <SeasonalThemeSettings />;
}
