import type { PrismaClientType } from "@sam-monorepo/database";
import {
  OAuthProviderRecordKind,
  type Prisma,
} from "@sam-monorepo/database/client";
import { createHash } from "node:crypto";
import type { ApplicationContext } from "../context.js";
import { REFRESH_TOKEN_GRACE_TIME_IN_MILLISECONDS } from "./constants.js";

/**
 * The storage of the library of the authentication service (`oidc-provider`).
 * The identifier is a secret for most kinds, thus the table has only its hash.
 * The payload must not contain it.
 */
export interface ProviderRecordKey {
  readonly kind: OAuthProviderRecordKind;
  readonly identifier: string;
}

export interface SaveProviderRecordInput extends ProviderRecordKey {
  readonly payload: Prisma.InputJsonObject;
  readonly uid: string | null;
  readonly grantId: string | null;
  readonly expiresAt: Date;
}

export interface ProviderRecord {
  readonly payload: Prisma.JsonObject;
  /** `consumeProviderRecord()` decides, also for parallel requests */
  readonly isConsumed: boolean;
}

/**
 * The kind is part of the hash: a code cannot be used as a refresh token. The
 * library makes each secret identifier from random bits, thus a hash without a
 * salt makes a copy of the database useless for an attacker.
 */
const hashKey = ({ kind, identifier }: ProviderRecordKey) =>
  createHash("sha256").update(`${kind}:${identifier}`).digest("hex");

export const saveProviderRecord = async (
  { prisma, now }: ApplicationContext,
  { payload, uid, grantId, expiresAt, ...key }: SaveProviderRecordInput,
) => {
  const data = { payload, uid, grantId, expiresAt };

  await prisma.oAuthProviderRecord.upsert({
    where: { idHash: hashKey(key) },
    create: {
      idHash: hashKey(key),
      kind: key.kind,
      createdAt: now(),
      ...data,
    },
    update: data,
    select: { idHash: true },
  });
};

const RECORD_SELECT = {
  payload: true,
  kind: true,
  grantId: true,
  createdAt: true,
  consumedAt: true,
  consumedAgainAt: true,
} as const satisfies Prisma.OAuthProviderRecordSelect;

type RecordRow = Prisma.OAuthProviderRecordGetPayload<{
  select: typeof RECORD_SELECT;
}>;

/**
 * The replacement that the client did not get: the refresh token was used
 * within the grace time, it was not used again, and nobody used its
 * replacement. Null for each other used record.
 */
const findLostReplacement = async (
  client: PrismaClientType | Prisma.TransactionClient,
  { kind, grantId, createdAt, consumedAt }: RecordRow,
  now: Date,
) => {
  if (
    kind !== OAuthProviderRecordKind.RefreshToken ||
    !consumedAt ||
    now.getTime() - consumedAt.getTime() >
      REFRESH_TOKEN_GRACE_TIME_IN_MILLISECONDS
  )
    return null;

  // Each refresh makes one new token, thus the oldest one is the replacement
  const replacement = await client.oAuthProviderRecord.findFirst({
    where: { grantId, kind, createdAt: { gt: createdAt } },
    orderBy: { createdAt: "asc" },
    select: { idHash: true, consumedAt: true },
  });

  return replacement && !replacement.consumedAt ? replacement : null;
};

const toProviderRecord = async (
  { prisma, now }: ApplicationContext,
  row: RecordRow | null,
): Promise<ProviderRecord | null> =>
  row && {
    payload: row.payload as Prisma.JsonObject,
    isConsumed:
      row.consumedAt !== null &&
      (row.consumedAgainAt !== null ||
        !(await findLostReplacement(prisma, row, now()))),
  };

export const findProviderRecord = async (
  context: ApplicationContext,
  key: ProviderRecordKey,
) =>
  toProviderRecord(
    context,
    await context.prisma.oAuthProviderRecord.findUnique({
      where: { idHash: hashKey(key) },
      select: RECORD_SELECT,
    }),
  );

export const findProviderRecordByUid = async (
  context: ApplicationContext,
  kind: OAuthProviderRecordKind,
  uid: string,
) =>
  toProviderRecord(
    context,
    await context.prisma.oAuthProviderRecord.findFirst({
      where: { kind, uid },
      select: RECORD_SELECT,
    }),
  );

/** Undoes the changes of the transaction */
class RecordConsumedError extends Error {
  override readonly name = "RecordConsumedError";
}

/**
 * Each code and each refresh token is valid for one use, also when parallel
 * requests send it.
 *
 * Exception: a client that did not get the answer of a refresh (for example
 * after a lost network connection) sends the used refresh token again. It
 * works once more within `REFRESH_TOKEN_GRACE_TIME_IN_MILLISECONDS` when
 * nobody used its replacement. The lost replacement then becomes used without
 * a second try, thus its later use revokes the grant.
 *
 * @returns False when the record was used before: possibly somebody stole it
 */
export const consumeProviderRecord = async (
  { prisma, now }: ApplicationContext,
  key: ProviderRecordKey,
): Promise<boolean> => {
  const idHash = hashKey(key);
  const consumedAt = now();

  try {
    await prisma.$transaction(async (transaction) => {
      // The conditional updates make a parallel request wait, and then it
      // finds no row
      const { count } = await transaction.oAuthProviderRecord.updateMany({
        where: { idHash, consumedAt: null },
        data: { consumedAt },
      });
      if (count === 1) return;

      const record = await transaction.oAuthProviderRecord.findUnique({
        where: { idHash },
        select: RECORD_SELECT,
      });
      const lostReplacement =
        record && (await findLostReplacement(transaction, record, consumedAt));
      if (!lostReplacement) throw new RecordConsumedError();

      const { count: secondUseCount } =
        await transaction.oAuthProviderRecord.updateMany({
          where: { idHash, consumedAgainAt: null },
          data: { consumedAgainAt: consumedAt },
        });
      const { count: lostReplacementCount } =
        await transaction.oAuthProviderRecord.updateMany({
          where: { idHash: lostReplacement.idHash, consumedAt: null },
          data: { consumedAt, consumedAgainAt: consumedAt },
        });
      if (secondUseCount === 0 || lostReplacementCount === 0)
        throw new RecordConsumedError();
    });
  } catch (error) {
    if (error instanceof RecordConsumedError) return false;

    throw error;
  }

  return true;
};

export const deleteProviderRecord = async (
  { prisma }: ApplicationContext,
  key: ProviderRecordKey,
) => {
  await prisma.oAuthProviderRecord.deleteMany({
    where: { idHash: hashKey(key) },
  });
};
