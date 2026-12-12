import { APP_NAMES, type AppId } from "@sam-monorepo/domain";
import type { Metadata } from "next";

/** The title of each page of the app ends with the name of the app */
export const getAppMetadata = (appId: AppId): Metadata => ({
  title: {
    template: `%s - ${APP_NAMES[appId]}`,
    default: APP_NAMES[appId],
  },
});
