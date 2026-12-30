import {
  OAuthProviderRecordKind,
  type Prisma,
} from "@sam-monorepo/database/client";

/** A grant of the authentication service or of the login of the app */
export const GRANT_WITH_REFRESH_TOKEN_WHERE = {
  OR: [
    {
      providerRecords: { some: { kind: OAuthProviderRecordKind.RefreshToken } },
    },
    { refreshTokens: { some: {} } },
  ],
} as const satisfies Prisma.OAuthGrantWhereInput;
