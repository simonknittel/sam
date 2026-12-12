import type { Prisma } from "@sam-monorepo/database/client";
import { ACTIVE_CITIZEN_WHERE } from "../citizen/activeCitizen.js";

/**
 * Only an approximation of the clearance: it ignores the inherited roles, the
 * level gate, the negation and the conditions of the user. The notification
 * router uses the effective permissions instead (`findClearedCitizens()` of the
 * application package).
 */
export const CAN_LOGIN_CITIZEN_WHERE: Prisma.CitizenWhereInput = {
  ...ACTIVE_CITIZEN_WHERE,
  roleAssignments: {
    some: {
      role: {
        permissionStrings: { some: { permissionString: "login;manage" } },
      },
    },
  },
};

/** Only an approximation, with the limits of `CAN_LOGIN_CITIZEN_WHERE` */
export const NOTIFIABLE_CITIZEN_WHERE: Prisma.CitizenWhereInput = {
  AND: [
    CAN_LOGIN_CITIZEN_WHERE,
    {
      roleAssignments: {
        some: {
          role: {
            permissionStrings: { some: { permissionString: "event;read" } },
          },
        },
      },
    },
  ],
};
