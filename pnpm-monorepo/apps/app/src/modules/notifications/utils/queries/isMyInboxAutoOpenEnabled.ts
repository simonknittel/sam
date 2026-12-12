import {
  getApplicationContext,
  getOptionalRequestActor,
} from "@/modules/application";
import { withTrace } from "@/modules/tracing/utils/withTrace";
import { findSetting } from "@sam-monorepo/application";
import { SettingKey } from "@sam-monorepo/domain";
import { cache } from "react";

export const isMyInboxAutoOpenEnabled = cache(
  withTrace("isMyInboxAutoOpenEnabled", async () => {
    const actor = await getOptionalRequestActor();
    if (!actor) return true;

    return findSetting(getApplicationContext(), actor, {
      key: SettingKey.InboxAutoOpen,
    });
  }),
);
