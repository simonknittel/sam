import { env } from "@/env";
import { createSigningKeyReader } from "@sam-monorepo/infrastructure";
import "server-only";

export const getEmbedSigningKey = createSigningKeyReader(
  env.EMBED_JWT_PRIVATE_KEY,
);
