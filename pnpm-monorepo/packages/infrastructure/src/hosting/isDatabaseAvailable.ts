import type { PrismaClientType } from "@sam-monorepo/database";
import { resolveWithin } from "./resolveWithin.js";

const DATABASE_CHECK_TIMEOUT_MILLISECONDS = 2_000;

/** True when the database answers a cheap query in time (for a health check) */
export const isDatabaseAvailable = (
  prisma: Pick<PrismaClientType, "$queryRaw">,
): Promise<boolean> =>
  resolveWithin(
    prisma.$queryRaw`SELECT 1`.then(
      () => true,
      () => false,
    ),
    DATABASE_CHECK_TIMEOUT_MILLISECONDS,
    false,
  );
