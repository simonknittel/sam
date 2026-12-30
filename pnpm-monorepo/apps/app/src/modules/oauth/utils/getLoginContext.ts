import "server-only";

import { getApplicationContext } from "@/modules/application";
import { createAppLoginContext } from "@sam-monorepo/application";

export const getLoginContext = () =>
  createAppLoginContext(getApplicationContext());
