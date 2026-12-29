import {
  consumeProviderRecord,
  deleteProviderRecord,
  findActiveGrant,
  findProviderRecord,
  findProviderRecordByUid,
  revokeGrant,
  saveProviderRecord,
  type ApplicationContext,
} from "@sam-monorepo/application";
import {
  Provider,
  errors,
  type Adapter,
  type AdapterPayload,
} from "oidc-provider";

const GRANT_MODEL = "Grant";

/** The kinds of the table. The configuration turns the other models off. */
const RECORD_KINDS = [
  "AuthorizationCode",
  "Interaction",
  "RefreshToken",
  "Session",
] as const;

type RecordKind = (typeof RECORD_KINDS)[number];

const isRecordKind = (model: string): model is RecordKind =>
  RECORD_KINDS.some((kind) => kind === model);

/** Without the secrets of the record itself and of the session */
const toStoredPayload = ({ jti: _jti, ...payload }: AdapterPayload) => {
  const { session } = payload;
  if (!session) return payload;

  const { cookie: _cookie, ...storedSession } = session;
  return { ...payload, session: storedSession };
};

const notSupported = (model: string) => async (): Promise<never> => {
  throw new Error(`The model ${model} has no storage`);
};

/**
 * The user made the grant in the consent (`createGrant()`), thus the library
 * only reads and revokes it
 */
const createGrantStorage = (context: ApplicationContext): Adapter => ({
  upsert: notSupported(GRANT_MODEL),
  consume: notSupported(GRANT_MODEL),
  findByUid: notSupported(GRANT_MODEL),
  findByUserCode: notSupported(GRANT_MODEL),
  revokeByGrantId: notSupported(GRANT_MODEL),

  find: async (grantId) => {
    const grant = await findActiveGrant(context, grantId);

    return grant
      ? {
          jti: grantId,
          kind: GRANT_MODEL,
          accountId: grant.userId,
          clientId: grant.clientId,
          resources: { [grant.resource]: grant.scope },
        }
      : undefined;
  },

  destroy: async (grantId) => {
    const grant = await findActiveGrant(context, grantId);
    if (!grant) return;

    // The client ends the connection for its user. Else a code or a refresh
    // token came a second time.
    const isEndedByClient = Provider.ctx?.oidc.route === "revocation";
    if (!isEndedByClient)
      context.log.warn("Reuse of a code or of a refresh token", { grantId });

    await revokeGrant(context, {
      grantId,
      clientId: grant.clientId,
      revokedById: isEndedByClient ? grant.userId : null,
      auditCreatedById: isEndedByClient ? grant.userId : null,
    });
  },
});

const createRecordStorage = (
  context: ApplicationContext,
  kind: RecordKind,
): Adapter => {
  const grantStorage = createGrantStorage(context);

  return {
    upsert: async (identifier, payload, expiresIn) => {
      if (expiresIn === undefined)
        throw new Error(`A record of the kind ${kind} has no lifetime`);

      await saveProviderRecord(context, {
        kind,
        identifier,
        payload: toStoredPayload(payload) as Parameters<
          typeof saveProviderRecord
        >[1]["payload"],
        uid: payload.uid ?? null,
        grantId: payload.grantId ?? null,
        expiresAt: new Date(context.now().getTime() + expiresIn * 1000),
      });
    },

    find: async (identifier) => {
      const record = await findProviderRecord(context, { kind, identifier });

      return record
        ? {
            ...(record.payload as AdapterPayload),
            jti: identifier,
            ...(record.isConsumed && { consumed: true }),
          }
        : undefined;
    },

    // The library compares only the user of the session, thus the payload
    // needs no identifier
    findByUid: async (uid) =>
      (await findProviderRecordByUid(context, kind, uid))?.payload as
        AdapterPayload | undefined,

    findByUserCode: notSupported("DeviceCode"),

    consume: async (identifier) => {
      if (await consumeProviderRecord(context, { kind, identifier })) return;

      // A parallel request was faster than the check of the library
      const record = await findProviderRecord(context, { kind, identifier });
      const grantId = record?.payload.grantId;
      if (typeof grantId === "string") await grantStorage.destroy(grantId);

      throw new errors.InvalidGrant("The token was used before");
    },

    destroy: (identifier) =>
      deleteProviderRecord(context, { kind, identifier }),

    // The library always revokes the grant too, and `revokeGrant()` deletes
    // all records of the grant
    revokeByGrantId: async () => undefined,
  };
};

/** The storage of `oidc-provider` for one model */
export const createProviderStorage =
  (context: ApplicationContext) =>
  (model: string): Adapter => {
    if (model === GRANT_MODEL) return createGrantStorage(context);
    if (isRecordKind(model)) return createRecordStorage(context, model);

    return {
      upsert: notSupported(model),
      find: async () => undefined,
      findByUid: notSupported(model),
      findByUserCode: notSupported(model),
      consume: notSupported(model),
      destroy: notSupported(model),
      revokeByGrantId: async () => undefined,
    };
  };
