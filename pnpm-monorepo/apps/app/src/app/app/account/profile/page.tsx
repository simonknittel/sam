import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { ProfileForm } from "@/modules/citizen/components/ProfileForm";
import { getOwnProfileSettings } from "@/modules/citizen/queries/getOwnProfileSettings";
import { AppId, SUPPORTED_TIMEZONES } from "@sam-monorepo/domain";
import { type Metadata } from "next";
import { notFound } from "next/navigation";

export const metadata: Metadata = {
  title: "Profil",
};

export default async function Page() {
  const authentication = await authorizeAppPage(
    AppId.Account,
    "/app/account/profile",
  );
  if (!authentication.session.entity) notFound();

  const citizen = await getOwnProfileSettings();

  return (
    <ProfileForm
      timezones={SUPPORTED_TIMEZONES}
      timezone={citizen.timezone}
      birthdayDay={citizen.birthdayDay}
      birthdayMonth={citizen.birthdayMonth}
    />
  );
}
