/**
 * `S3_PUBLIC_URL` is either a bare host (https implied) or a full base URL
 * (see `env.ts` of the app)
 */
export const resolvePublicUploadBaseUrl = (publicUrl: string) =>
  publicUrl.includes("://")
    ? publicUrl.replace(/\/+$/, "")
    : `https://${publicUrl}`;
