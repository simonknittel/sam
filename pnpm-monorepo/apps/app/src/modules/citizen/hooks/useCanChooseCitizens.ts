"use client";

import { useAuthentication } from "@/modules/auth/hooks/useAuthentication";

/** The client version of `canChooseCitizens()` */
export const useCanChooseCitizens = () => {
  const authentication = useAuthentication();
  return (
    authentication !== false && authentication.authorize("citizen", "read")
  );
};
