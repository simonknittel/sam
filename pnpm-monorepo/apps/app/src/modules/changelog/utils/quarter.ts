import type { Quarter } from "@sam-monorepo/domain";

export const formatQuarterLabel = (quarter: Quarter) => quarter.toUpperCase();
