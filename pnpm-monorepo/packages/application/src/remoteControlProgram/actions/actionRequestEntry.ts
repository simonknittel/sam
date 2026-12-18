import type { Prisma } from "@sam-monorepo/database/client";
import {
  ActionRequesterKind,
  ActionResult,
  CapabilityId,
} from "@sam-monorepo/domain";
import {
  CITIZEN_REFERENCE_SELECT,
  toCitizenReference,
  type CitizenReference,
} from "../../citizenReference.js";

/** One entry of the action log (see "Action log" of the concept) */
export interface ActionRequestEntry {
  readonly id: string;
  /** The `request_id` of the protocol */
  readonly requestId: string;
  /** Null when the owner was deleted */
  readonly owner: CitizenReference | null;
  /** Null when the requester was deleted */
  readonly requester: CitizenReference | null;
  readonly requesterKind: ActionRequesterKind;
  /** The runtime that got the request. Null when no runtime got it. */
  readonly runtimeId: string | null;
  readonly capabilityId: CapabilityId;
  readonly capabilityVersion: number;
  /** One name of `GAME_ACTIONS`, for example `v_lights_on` */
  readonly actionName: string;
  /** Null: no hold time */
  readonly holdMilliseconds: number | null;
  readonly result: ActionResult;
  /**
   * Null for `applied`. Else usually a value of `ActionResultReason`: a
   * runtime can send others.
   */
  readonly reason: string | null;
  /** The times of the app */
  readonly requestedAt: Date;
  readonly completedAt: Date;
}

export const ACTION_REQUEST_ENTRY_SELECT = {
  id: true,
  requestId: true,
  owner: { select: CITIZEN_REFERENCE_SELECT },
  requester: { select: CITIZEN_REFERENCE_SELECT },
  requesterKind: true,
  runtimeId: true,
  capabilityId: true,
  capabilityVersion: true,
  actionName: true,
  holdMilliseconds: true,
  result: true,
  reason: true,
  requestedAt: true,
  completedAt: true,
} as const satisfies Prisma.RemoteControlProgramActionRequestSelect;

type ActionRequestEntryRow =
  Prisma.RemoteControlProgramActionRequestGetPayload<{
    select: typeof ACTION_REQUEST_ENTRY_SELECT;
  }>;

const toKnownValue = <Value extends string>(
  values: Readonly<Record<string, Value>>,
  value: string,
  column: string,
): Value => {
  const knownValue = Object.values(values).find((known) => known === value);
  // Only `requestGameAction()` writes the rows, with the values of the domain
  if (knownValue === undefined)
    throw new Error(`Unknown value of ${column} in the action log: ${value}`);

  return knownValue;
};

export const toActionRequestEntry = (
  row: ActionRequestEntryRow,
): ActionRequestEntry => ({
  id: row.id,
  requestId: row.requestId,
  owner: toCitizenReference(row.owner),
  requester: toCitizenReference(row.requester),
  requesterKind: toKnownValue(
    ActionRequesterKind,
    row.requesterKind,
    "requesterKind",
  ),
  runtimeId: row.runtimeId,
  capabilityId: toKnownValue(CapabilityId, row.capabilityId, "capabilityId"),
  capabilityVersion: row.capabilityVersion,
  actionName: row.actionName,
  holdMilliseconds: row.holdMilliseconds,
  result: toKnownValue(ActionResult, row.result, "result"),
  reason: row.reason,
  requestedAt: row.requestedAt,
  completedAt: row.completedAt,
});
