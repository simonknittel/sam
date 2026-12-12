import { SettingKey } from "@sam-monorepo/domain";
import type { ApplicationContext } from "../context.js";
import { readSettingValue } from "../settings/readSettings.js";

/** No permission check, see the README */
export const getAuecConversionRate = (
  context: Pick<ApplicationContext, "prisma">,
): Promise<number> => readSettingValue(context, SettingKey.AuecConversionRate);
