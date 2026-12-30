import {
  OAuthProviderRecordKind,
  type Prisma,
} from "@sam-monorepo/database/client";

export const GRANT_WITH_REFRESH_TOKEN_WHERE = {
  providerRecords: { some: { kind: OAuthProviderRecordKind.RefreshToken } },
} as const satisfies Prisma.OAuthGrantWhereInput;
