import type { Prisma } from "@sam-monorepo/database/client";
import type {
  ConnectorId,
  CurrentState,
  StateFieldChange,
  StateFieldScalar,
  StateValue,
} from "@sam-monorepo/domain";
import type { ApplicationContext } from "../../context.js";
import type { StateObservation } from "./deriveStateValues.js";
import { GRPC_STALE_AFTER_MILLISECONDS } from "./grpcFrameUpload.js";
import type { FrameTime } from "./runtimeClock.js";
import type { RuntimeOwner } from "./stateUploadMemory.js";

type DatabaseClient = ApplicationContext["prisma"];

/** The context of all values of one upload (principle 13) */
export interface StateValueContext {
  readonly connectorVersion: number;
  /** The version of the mapping of the gRPC frames that derived the values */
  readonly mappingVersion: number;
  readonly gameEnvironment: string | null;
  readonly gameBuild: string | null;
}

/** The value of one state at one time */
export interface ObservedStateValue {
  readonly stateValue: StateValue;
  readonly observedAt: Date;
  /** The frame with the value */
  readonly frameTime: FrameTime;
}

/** The newest value of each state, in the order of the mapping */
export const getNewestValues = (
  observations: readonly StateObservation[],
): ObservedStateValue[] =>
  Array.from(
    new Map(
      observations.flatMap(({ values, observedAt, frameTime }) =>
        values.map((stateValue) => [
          stateValue.capability_id,
          { stateValue, observedAt, frameTime },
        ]),
      ),
    ).values(),
  );

/** The viewers get no value that is older than the stale time */
export const isStaleValue = (
  { observedAt }: Pick<ObservedStateValue, "observedAt">,
  now: Date,
) => now.getTime() - observedAt.getTime() > GRPC_STALE_AFTER_MILLISECONDS;

export const createCurrentState = (
  { ownerId }: RuntimeOwner,
  connectorId: ConnectorId,
  valueContext: StateValueContext,
  {
    stateValue,
    observedAt,
  }: Pick<ObservedStateValue, "stateValue" | "observedAt">,
  receivedAt: Date,
): CurrentState => ({
  ...stateValue,
  observed_at: observedAt.toISOString(),
  game_environment: valueContext.gameEnvironment,
  game_build: valueContext.gameBuild,
  owner_id: ownerId,
  connector_id: connectorId,
  received_at: receivedAt.toISOString(),
});

/** The value replaces the current state of the runtime */
export const createCurrentStateWrite = (
  prisma: DatabaseClient,
  { ownerId, runtimeId }: RuntimeOwner,
  connectorId: ConnectorId,
  valueContext: StateValueContext,
  { stateValue, observedAt }: ObservedStateValue,
  receivedAt: Date,
) => {
  const key = {
    ownerId,
    capabilityId: stateValue.capability_id,
    connectorId,
    runtimeId,
  };
  const row = {
    ...valueContext,
    capabilityVersion: stateValue.capability_version,
    value: stateValue.value,
    observedAt,
    receivedAt,
  };

  return prisma.remoteControlProgramCurrentState.upsert({
    where: { ownerId_capabilityId_connectorId_runtimeId: key },
    create: { ...key, ...row },
    update: row,
    select: { id: true },
  });
};

/** The value columns of the history of the fields. A row has one of them. */
const toValueColumn = (
  value: StateFieldScalar | null,
): Pick<
  Prisma.RemoteControlProgramFieldHistoryCreateManyInput,
  "numberValue" | "textValue" | "booleanValue"
> => {
  switch (typeof value) {
    case "number":
      return { numberValue: value };
    case "string":
      return { textValue: value };
    case "boolean":
      return { booleanValue: value };
    default:
      return {};
  }
};

export const createFieldHistoryRows = (
  ownerId: string,
  periodId: string,
  changes: readonly StateFieldChange[],
): Prisma.RemoteControlProgramFieldHistoryCreateManyInput[] =>
  changes.map(
    ({ capabilityId, fieldPath, observedAt, value, isPeriodStart }) => ({
      periodId,
      ownerId,
      capabilityId,
      fieldPath,
      observedAt,
      isPeriodStart,
      ...toValueColumn(value),
    }),
  );
