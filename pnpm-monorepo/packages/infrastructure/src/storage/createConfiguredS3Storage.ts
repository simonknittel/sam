import type { FileStorage } from "@sam-monorepo/application";
import { createS3Client, type S3ClientOptions } from "./createS3Client.js";
import { createS3Storage } from "./createS3Storage.js";

export interface S3StorageSettings {
  /**
   * An S3-compatible provider, for example the local RustFS container. Takes
   * precedence over `accountId`.
   */
  readonly endpoint: string | undefined;
  /** An account of Cloudflare R2 */
  readonly accountId: string | undefined;
  readonly accessKeyId: string;
  readonly secretAccessKey: string;
  readonly bucketName: string;
}

/** Null without an endpoint and without an account */
export const createConfiguredS3Storage = ({
  endpoint,
  accountId,
  accessKeyId,
  secretAccessKey,
  bucketName,
}: S3StorageSettings): FileStorage | null => {
  const credentials = { accessKeyId, secretAccessKey };
  let clientOptions: S3ClientOptions;
  if (endpoint !== undefined) clientOptions = { endpoint, credentials };
  else if (accountId) clientOptions = { accountId, credentials };
  else return null;

  return createS3Storage({ client: createS3Client(clientOptions), bucketName });
};
