import { Tile } from "@/modules/common/components/Tile";
import { getAdminSetting } from "@/modules/settings/queries/getAdminSettings";
import { SettingKey } from "@sam-monorepo/domain";
import clsx from "clsx";
import { getRoleSalaries } from "../queries/getRoleSalaries";
import { RoleSalariesClient } from "./RoleSalariesClient";

interface Props {
  readonly className?: string;
}

export const RoleSalaries = async ({ className }: Props) => {
  const [salaries, auecConversionRate] = await Promise.all([
    getRoleSalaries(),
    getAdminSetting(SettingKey.AuecConversionRate),
  ]);

  return (
    <Tile heading="Gehälter" className={clsx(className)}>
      <RoleSalariesClient
        initialSalaries={salaries}
        auecConversionRate={auecConversionRate}
      />
    </Tile>
  );
};
