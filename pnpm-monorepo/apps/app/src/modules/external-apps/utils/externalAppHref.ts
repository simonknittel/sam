/** @param pageSlug Empty for the start page */
export const getExternalAppHref = (appSlug: string, pageSlug = "") =>
  pageSlug
    ? `/app/external/${appSlug}/${pageSlug}`
    : `/app/external/${appSlug}`;

export const EXTERNAL_APP_ADMINISTRATION_HREF = "/app/apps/external";

export const getExternalAppAdministrationHref = (externalAppId: string) =>
  `${EXTERNAL_APP_ADMINISTRATION_HREF}/${externalAppId}`;
