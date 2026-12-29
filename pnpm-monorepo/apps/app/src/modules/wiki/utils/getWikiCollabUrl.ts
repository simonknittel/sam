import { env } from "@/env";

/** Without the settings of the collab server, the pages are read-only */
export const getWikiCollabUrl = () =>
  env.COLLAB_JWT_SECRET && env.COLLAB_URL ? env.COLLAB_URL : null;
