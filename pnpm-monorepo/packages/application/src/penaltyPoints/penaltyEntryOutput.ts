import type {
  PenaltyEntryCitizenOutput,
  PenaltyEntryOutput,
} from "@sam-monorepo/api-contract";
import type { Prisma } from "@sam-monorepo/database/client";
import {
  CITIZEN_REFERENCE_SELECT,
  type CitizenReferenceRow,
} from "../citizenReference.js";

export const PENALTY_ENTRY_SELECT = {
  id: true,
  points: true,
  reason: true,
  createdAt: true,
  expiresAt: true,
  deletedAt: true,
  citizen: { select: CITIZEN_REFERENCE_SELECT },
  createdBy: { select: CITIZEN_REFERENCE_SELECT },
} as const satisfies Prisma.PenaltyEntrySelect;

const toCitizenOutput = (
  citizen: CitizenReferenceRow,
): PenaltyEntryCitizenOutput => ({
  id: citizen.id,
  handle: citizen.deletedAt ? null : citizen.handle,
  deleted_at: citizen.deletedAt?.toISOString() ?? null,
});

export const toPenaltyEntryOutput = (
  entry: Prisma.PenaltyEntryGetPayload<{ select: typeof PENALTY_ENTRY_SELECT }>,
): PenaltyEntryOutput => ({
  id: entry.id,
  citizen: toCitizenOutput(entry.citizen),
  points: entry.points,
  reason: entry.reason,
  created_at: entry.createdAt.toISOString(),
  created_by: entry.createdBy && toCitizenOutput(entry.createdBy),
  expires_at: entry.expiresAt?.toISOString() ?? null,
  deleted_at: entry.deletedAt?.toISOString() ?? null,
});
