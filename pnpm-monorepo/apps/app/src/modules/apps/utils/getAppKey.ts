import { AppKeyNamespace } from "@sam-monorepo/domain";
import { AppKind, type AppLink } from "./types";

/**
 * For example `integrated:dashboard`. Redacted apps carry no slug and therefore
 * no key, which is what keeps them out of the favorites.
 */
export const getAppKey = (app: AppLink): string | undefined => {
  switch (app.kind) {
    case AppKind.Integrated:
      return `${AppKeyNamespace.Integrated}:${app.slug}`;

    case AppKind.External:
      return `${AppKeyNamespace.External}:${app.slug}`;

    case AppKind.Redacted:
      return undefined;

    default:
      throw new Error(`Unknown app kind: ${app satisfies never}`);
  }
};
