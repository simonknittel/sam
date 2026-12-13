"use client";

import { CitizenAvatarSize } from "@/modules/common/components/CitizenAvatarSize";
import { CitizenLink } from "@/modules/common/components/CitizenLink";
import { YesNoCheckbox } from "@/modules/common/components/form/YesNoCheckbox";
import { parseChoice } from "@/modules/common/components/layouts/SidebarLayout/Filters/useListFilterUpdate";
import { Table, TBody, THead, TRow } from "@/modules/common/components/Table";
import { formatDate } from "@/modules/common/utils/formatDate";
import {
  compareBy,
  searchAndSortList,
  SortOrder,
  type SortComparators,
} from "@/modules/common/utils/searchAndSortList";
import type { Citizen } from "@sam-monorepo/database/browser";
import {
  CyclePhase,
  getCitizenDisplayName,
  getPayoutState,
  PayoutState,
} from "@sam-monorepo/domain";
import { useQueryState } from "nuqs";
import type { getProfitDistributionCycleById } from "../queries/getProfitDistributionCycleById";
import {
  cycleParticipantFilters,
  CycleParticipantSort,
} from "../utils/cycleParticipantFilters";
import { CitizenTableForm } from "./CitizenTableForm";

interface Row {
  readonly id: string;
  readonly citizen: Pick<Citizen, "id" | "handle" | "deletedAt">;
  readonly displayName: string;
  readonly silc: number;
  readonly auec: number | null;
  readonly payoutState: PayoutState;
  readonly cededAt: Date | null;
  readonly acceptedAt: Date | null;
  readonly disbursedAt: Date | null;
}

const COLUMNS = "256px 64px 128px 256px 128px 128px 128px";

const getDisplayName = (row: Row) => row.displayName;
const getSilc = (row: Row) => row.silc;
const getRowPayoutState = (row: Row) => row.payoutState;
/** A checked box comes first in the descending order */
const isCeded = (row: Row) => Number(row.cededAt !== null);
const isAccepted = (row: Row) => Number(row.acceptedAt !== null);
const isDisbursed = (row: Row) => Number(row.disbursedAt !== null);
const byMemberAscending = compareBy(getDisplayName, SortOrder.Ascending);

const COMPARATORS: SortComparators<Row, CycleParticipantSort> = {
  [CycleParticipantSort.MemberAscending]: byMemberAscending,
  [CycleParticipantSort.MemberDescending]: compareBy(
    getDisplayName,
    SortOrder.Descending,
  ),
  [CycleParticipantSort.SilcDescending]: compareBy(
    getSilc,
    SortOrder.Descending,
    byMemberAscending,
  ),
  [CycleParticipantSort.SilcAscending]: compareBy(
    getSilc,
    SortOrder.Ascending,
    byMemberAscending,
  ),
  [CycleParticipantSort.StatusAscending]: compareBy(
    getRowPayoutState,
    SortOrder.Ascending,
    byMemberAscending,
  ),
  [CycleParticipantSort.StatusDescending]: compareBy(
    getRowPayoutState,
    SortOrder.Descending,
    byMemberAscending,
  ),
  [CycleParticipantSort.CededDescending]: compareBy(
    isCeded,
    SortOrder.Descending,
    byMemberAscending,
  ),
  [CycleParticipantSort.CededAscending]: compareBy(
    isCeded,
    SortOrder.Ascending,
    byMemberAscending,
  ),
  [CycleParticipantSort.AcceptedDescending]: compareBy(
    isAccepted,
    SortOrder.Descending,
    byMemberAscending,
  ),
  [CycleParticipantSort.AcceptedAscending]: compareBy(
    isAccepted,
    SortOrder.Ascending,
    byMemberAscending,
  ),
  [CycleParticipantSort.DisbursedDescending]: compareBy(
    isDisbursed,
    SortOrder.Descending,
    byMemberAscending,
  ),
  [CycleParticipantSort.DisbursedAscending]: compareBy(
    isDisbursed,
    SortOrder.Ascending,
    byMemberAscending,
  ),
};

const sortField = cycleParticipantFilters.fields.sort;
const sortParser = parseChoice(sortField, sortField.choices ?? []);

interface Props {
  readonly className?: string;
  readonly cycleData: NonNullable<
    Awaited<ReturnType<typeof getProfitDistributionCycleById>>
  >;
}

export const CitizenTable = ({ className, cycleData }: Props) => {
  const [sort] = useQueryState(sortField.name, sortParser);
  const rowsByCitizenId = new Map<string, Row>();

  if (cycleData.currentPhase === CyclePhase.Collection) {
    for (const citizen of cycleData.allSilcBalances) {
      const silc = citizen.silcBalance;

      const participant = cycleData.cycle.participants.find(
        (participant) => participant.citizenId === citizen.id,
      );
      let cededAt = null;
      let acceptedAt = null;
      let disbursedAt = null;
      if (participant) {
        cededAt = participant.cededAt;
        acceptedAt = participant.acceptedAt;
        disbursedAt = participant.disbursedAt;
      }

      rowsByCitizenId.set(citizen.id, {
        id: citizen.id,
        citizen,
        displayName: getCitizenDisplayName(citizen),
        silc,
        auec: null,
        payoutState: PayoutState.PayoutNotYetStarted,
        cededAt,
        acceptedAt,
        disbursedAt,
      });
    }
  }

  for (const participant of cycleData.cycle.participants) {
    const silc =
      (cycleData.currentPhase === CyclePhase.Collection
        ? participant.citizen.silcBalance
        : participant.silcBalanceSnapshot) || 0;

    const auec =
      silc && cycleData.auecPerSilc ? silc * cycleData.auecPerSilc : null;

    const payoutState = getPayoutState(cycleData.cycle, participant);

    if (rowsByCitizenId.has(participant.citizen.id)) {
      rowsByCitizenId.set(participant.citizen.id, {
        ...rowsByCitizenId.get(participant.citizen.id)!,
        silc,
        auec,
        payoutState,
        cededAt: participant.cededAt,
        acceptedAt: participant.acceptedAt,
        disbursedAt: participant.disbursedAt,
      });
      continue;
    }

    rowsByCitizenId.set(participant.citizen.id, {
      id: participant.citizen.id,
      citizen: participant.citizen,
      displayName: getCitizenDisplayName(participant.citizen),
      silc,
      auec,
      payoutState,
      cededAt: participant.cededAt,
      acceptedAt: participant.acceptedAt,
      disbursedAt: participant.disbursedAt,
    });
  }

  const rows = searchAndSortList([...rowsByCitizenId.values()], {
    compare: COMPARATORS[sort],
  });

  return (
    <CitizenTableForm cycleId={cycleData.cycle.id} className="overflow-x-auto">
      <Table className={className} columns={COLUMNS}>
        <THead>
          <th>Member</th>
          <th>SILC</th>
          <th>aUEC</th>
          <th>Status</th>
          <th className="text-center">Abgetreten</th>
          <th className="text-center">Zugestimmt</th>
          <th className="text-center">Ausgezahlt</th>
        </THead>

        <TBody>
          {rows.map((row) => (
            <CitizenTableRow
              // A different cycle starts the checkboxes with its own values
              key={`${cycleData.cycle.id}_${row.id}`}
              row={row}
              cycleId={cycleData.cycle.id}
              currentPhase={cycleData.currentPhase}
            />
          ))}
        </TBody>
      </Table>
    </CitizenTableForm>
  );
};

interface PayoutStateLabelProps {
  readonly payoutState: PayoutState;
  readonly acceptedAt: Date | null;
}

const PayoutStateLabel = ({
  payoutState,
  acceptedAt,
}: PayoutStateLabelProps) => {
  switch (payoutState) {
    case PayoutState.NotParticipating:
      return <span>-</span>;

    case PayoutState.Ceded:
      return <span>Abgetreten</span>;

    case PayoutState.PayoutNotYetStarted:
      return <span>Auszahlung noch nicht gestartet</span>;

    case PayoutState.AwaitingAcceptance:
      return <span className="text-red-500">Zustimmung ausstehend</span>;

    case PayoutState.AwaitingPayout:
      return (
        <span className="flex flex-col">
          <span className="text-blue-500">Auszahlung ausstehend</span>{" "}
          <span className="text-xs text-neutral-500">
            (zugestimmt am {formatDate(acceptedAt)})
          </span>
        </span>
      );

    case PayoutState.Disbursed:
      return <span className="text-green-500">Ausgezahlt</span>;

    case PayoutState.Expired:
      return <span className="text-blue-500">Verfallen</span>;

    case PayoutState.PayoutOverdue:
      return <span className="text-red-500">Überfällig</span>;

    default:
      throw new Error(`Unknown payoutState: ${payoutState satisfies never}`);
  }
};

interface CitizenTableRowProps {
  readonly row: Row;
  readonly cycleId: string;
  readonly currentPhase: CyclePhase;
}

const CitizenTableRow = ({
  row,
  cycleId,
  currentPhase,
}: CitizenTableRowProps) => {
  const citizenId = row.citizen.id;

  return (
    <TRow>
      <td className="overflow-hidden">
        <CitizenLink citizen={row.citizen} avatarSize={CitizenAvatarSize.Row} />
      </td>

      <td className="overflow-hidden">{row.silc.toLocaleString("de")}</td>

      <td className="overflow-hidden">
        {row.auec ? row.auec.toLocaleString("de") : "-"}
      </td>

      <td className="overflow-hidden">
        <PayoutStateLabel
          payoutState={row.payoutState}
          acceptedAt={row.acceptedAt}
        />
      </td>

      <td className="overflow-hidden">
        <div className="flex justify-center">
          <YesNoCheckbox
            name={`ceded_${cycleId}_${citizenId}`}
            aria-label={`Abgetreten: ${row.displayName}`}
            defaultChecked={Boolean(row.cededAt)}
            disabled={
              ![CyclePhase.Collection, CyclePhase.PayoutPreparation].includes(
                currentPhase,
              )
            }
            hideLabel
          />
        </div>
      </td>

      <td className="overflow-hidden">
        <div className="flex justify-center">
          <YesNoCheckbox
            name={`accepted_${cycleId}_${citizenId}`}
            aria-label={`Zugestimmt: ${row.displayName}`}
            defaultChecked={Boolean(row.acceptedAt)}
            disabled={currentPhase !== CyclePhase.Payout}
            hideLabel
          />
        </div>
      </td>

      <td className="overflow-hidden">
        <div className="flex justify-center">
          <YesNoCheckbox
            name={`disbursed_${cycleId}_${citizenId}`}
            aria-label={`Ausgezahlt: ${row.displayName}`}
            defaultChecked={Boolean(row.disbursedAt)}
            disabled={currentPhase !== CyclePhase.Payout}
            hideLabel
          />
        </div>
      </td>
    </TRow>
  );
};
