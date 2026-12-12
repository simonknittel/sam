import { authorizeAppPage } from "@/modules/apps/utils/authorizeAppPage";
import { SuspenseWithErrorBoundaryTile } from "@/modules/common/components/SuspenseWithErrorBoundaryTile";
import { Tile } from "@/modules/common/components/Tile";
import { AdminSettingTiles } from "@/modules/settings/components/AdminSettingTiles";
import { AuecConversionTotal } from "@/modules/silc/components/AuecConversionTotal";
import { ExpireAllSilc } from "@/modules/silc/components/ExpireAllSilc";
import { RefreshSilcBalances } from "@/modules/silc/components/RefreshSilcBalances";
import { RoleSalaries } from "@/modules/silc/components/RoleSalaries";
import { AppId, SettingKey } from "@sam-monorepo/domain";
import { type Metadata } from "next";

export const metadata: Metadata = {
  title: "Einstellungen",
};

export default async function Page() {
  const authentication = await authorizeAppPage(
    AppId.Silc,
    "/app/silc/settings",
  );
  await authentication.authorizePage("silcSetting", "manage");

  const [silcBalanceOfOtherCitizenRead, silcBalanceOfOtherCitizenManage] =
    await Promise.all([
      authentication.authorize("silcBalanceOfOtherCitizen", "read"),
      authentication.authorize("silcBalanceOfOtherCitizen", "manage"),
    ]);

  return (
    <div className="flex flex-col gap-4">
      <SuspenseWithErrorBoundaryTile>
        <AdminSettingTiles
          appId={AppId.Silc}
          fieldExtras={{
            [SettingKey.AuecConversionRate]: silcBalanceOfOtherCitizenRead && (
              <AuecConversionTotal />
            ),
          }}
        />
      </SuspenseWithErrorBoundaryTile>

      <SuspenseWithErrorBoundaryTile>
        <RoleSalaries />
      </SuspenseWithErrorBoundaryTile>

      {silcBalanceOfOtherCitizenManage && (
        <Tile heading="Other" childrenClassName="flex gap-2">
          <RefreshSilcBalances />
          <ExpireAllSilc />
        </Tile>
      )}
    </div>
  );
}
