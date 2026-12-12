import { Tile } from "@/modules/common/components/Tile";
import { getWikiContext } from "@/modules/wiki/queries/getWikiContext";
import { getManageableWikiPageTargets } from "@/modules/wiki/utils/getWikiPageTargets";
import {
  getSettingTilesOfApp,
  SettingInputType,
  type AppId,
} from "@sam-monorepo/domain";
import type { ReactNode } from "react";
import { getAdminSettings } from "../queries/getAdminSettings";
import { AdminSettingField } from "./AdminSettingField";

interface Props {
  readonly appId: AppId;
  /**
   * Content below the input of a number field, by the key of the setting. A
   * client component in it reads the value before the save with
   * `useSettingDraftValue()`.
   */
  readonly fieldExtras?: Readonly<Partial<Record<string, ReactNode>>>;
}

/**
 * The wiki settings are global curation by `wiki;manage`, thus the options
 * are all pages
 */
const getWikiPageOptions = async () => {
  const context = await getWikiContext();
  return context ? getManageableWikiPageTargets(context) : [];
};

/**
 * The generic tiles of the admin settings of an app (see
 * `getSettingTilesOfApp()`), each field with its own save button. The page
 * checks the permission to see the settings, and the save checks the
 * permission of each setting.
 */
export const AdminSettingTiles = async ({ appId, fieldExtras }: Props) => {
  const tiles = getSettingTilesOfApp(appId);
  const fields = tiles.flatMap((tile) => tile.fields);
  const hasWikiPageField = fields.some(
    (field) => field.input.type === SettingInputType.WikiPage,
  );

  const [settings, wikiPageOptions] = await Promise.all([
    getAdminSettings(fields.map((field) => field.key)),
    hasWikiPageField ? getWikiPageOptions() : [],
  ]);
  const valuesByKey = new Map(
    settings.map((setting) => [setting.key, setting.value]),
  );

  return tiles.map((tile) => (
    <Tile key={tile.id} heading={tile.title}>
      {tile.description && (
        <p className="mb-4 text-sm text-neutral-400">{tile.description}</p>
      )}

      <div className="flex flex-col gap-8">
        {tile.fields.map((field) => (
          <AdminSettingField
            key={field.key}
            settingKey={field.key}
            input={field.input}
            value={valuesByKey.get(field.key) ?? null}
            wikiPageOptions={
              field.input.type === SettingInputType.WikiPage
                ? wikiPageOptions
                : undefined
            }
            extra={fieldExtras?.[field.key]}
          />
        ))}
      </div>
    </Tile>
  ));
};
