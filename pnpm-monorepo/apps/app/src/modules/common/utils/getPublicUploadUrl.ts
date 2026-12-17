import { getBrowserSettings } from "./getBrowserSettings";

export const getPublicUploadUrl = (uploadId: string) =>
  `${getBrowserSettings().publicUploadBaseUrl}/${uploadId}`;
