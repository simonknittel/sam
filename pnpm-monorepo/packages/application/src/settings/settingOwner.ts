import { SettingScope } from "@sam-monorepo/domain";

export type SettingOwner =
  | { readonly scope: SettingScope.Admin }
  | { readonly scope: SettingScope.Citizen; readonly citizenId: string }
  | {
      readonly scope: SettingScope.OAuthGrant;
      readonly oauthGrantId: string;
      /** The client of the grant, for the audit events */
      readonly oauthClientId: string;
    };

export const ADMIN_SETTING_OWNER: SettingOwner = { scope: SettingScope.Admin };

/** The owner columns of the rows of the owner */
export const getSettingOwnerColumns = (owner: SettingOwner) => ({
  citizenId: owner.scope === SettingScope.Citizen ? owner.citizenId : null,
  oauthGrantId:
    owner.scope === SettingScope.OAuthGrant ? owner.oauthGrantId : null,
});
