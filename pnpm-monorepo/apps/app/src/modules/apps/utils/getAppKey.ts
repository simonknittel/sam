import { toExternalAppKey, toIntegratedAppKey } from "@sam-monorepo/domain";
import { AppKind, type AppLink, type OpenableAppLink } from "./types";

/** For example `integrated:dashboard` */
export const getAppKey = ({ kind, slug }: OpenableAppLink): string => {
  switch (kind) {
    case AppKind.Integrated:
      return toIntegratedAppKey(slug);

    case AppKind.External:
      return toExternalAppKey(slug);

    default:
      throw new Error(`Unknown app kind: ${kind satisfies never}`);
  }
};

/**
 * The React key of an app in a list. An external app can have the name or the
 * slug of an integrated app.
 */
export const getAppListKey = (app: AppLink): string =>
  app.kind === AppKind.Redacted ? `redacted:${app.id}` : getAppKey(app);
