import { Tile } from "@/modules/common/components/Tile";
import { getMySettingSwitches } from "@/modules/settings/queries/getMySettingSwitches";
import {
  getSettingFamilyKey,
  SeasonalEventKey,
  SettingFamily,
} from "@sam-monorepo/domain";
import { formatSeasonalThemeRangeLabel } from "../utils/formatSeasonalThemeRangeLabel";
import { SEASONAL_THEMES } from "../utils/SEASONAL_THEMES";
import type { SeasonalThemeSettingRow } from "./SeasonalThemeSettingsForm";
import { SeasonalThemeSettingsForm } from "./SeasonalThemeSettingsForm";

interface Props {
  readonly className?: string;
}

export const SeasonalThemeSettings = async ({ className }: Props) => {
  const settings = await getMySettingSwitches(SettingFamily.SeasonalTheme);
  const valuesByKey = new Map(
    settings.map((setting) => [setting.key, setting.value]),
  );

  const rows: SeasonalThemeSettingRow[] = Object.values(SeasonalEventKey).map(
    (eventKey) => {
      const settingKey = getSettingFamilyKey(
        SettingFamily.SeasonalTheme,
        eventKey,
      );

      return {
        eventKey,
        settingKey,
        title: SEASONAL_THEMES[eventKey].title,
        dateRangeLabel: formatSeasonalThemeRangeLabel(eventKey),
        enabled: valuesByKey.get(settingKey) !== false,
      };
    },
  );

  return (
    <Tile
      className={className}
      heading="Saisonale Events"
      subheading="Zu besonderen Anlässen schmückt sich die App mit Dekorationen und einer eigenen Schrift und begrüßt dich auf dem Dashboard. Hier schaltest du einzelne Anlässe für dich aus."
    >
      <SeasonalThemeSettingsForm rows={rows} />
    </Tile>
  );
};
