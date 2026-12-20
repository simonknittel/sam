"use client";

import { QueryErrorNote } from "@/modules/auec-wallet/components/QueryErrorNote";
import { BreakableName } from "@/modules/common/components/BreakableName";
import Note from "@/modules/common/components/Note";
import { Tile } from "@/modules/common/components/Tile";
import { api, type RouterOutputs } from "@/trpc/react";
import {
  getRawFieldDescription,
  GRPC_CONNECTOR,
  RawFrameFieldKind,
} from "@sam-monorepo/domain";
import { formatTimeWithSeconds } from "../utils/formatTimeWithSeconds";
import { INSPECTOR_SECTION_IDS } from "../utils/inspectorSections";
import { FieldName } from "./FieldName";

type RawFrame = NonNullable<
  RouterOutputs["remoteControlProgram"]["readOwnLatestRawFrame"]["frame"]
>;

type RawFrameField = RawFrame["fields"][number];

const formatFieldValue = (field: RawFrameField) => {
  switch (field.kind) {
    case RawFrameFieldKind.Varint:
    case RawFrameFieldKind.Text:
    case RawFrameFieldKind.Bytes:
      return field.value;

    case RawFrameFieldKind.Float:
    case RawFrameFieldKind.Double:
      return String(field.value);

    case RawFrameFieldKind.PackedFloats:
      return field.value.join(", ");

    case RawFrameFieldKind.Empty:
      return "";

    default:
      throw new Error(`Unknown raw frame field: ${field satisfies never}`);
  }
};

/**
 * The relay stores one block of frames in the time of a history block, and the
 * live lane stores none. Half of this time shows a new frame a maximum of 5
 * seconds late.
 */
const REFRESH_INTERVAL_MILLISECONDS =
  GRPC_CONNECTOR.historyBlockMilliseconds / 2;

const useRawFrameQuery = () =>
  api.remoteControlProgram.readOwnLatestRawFrame.useQuery(undefined, {
    retry: false,
    // Only while the tab is visible
    refetchInterval: REFRESH_INTERVAL_MILLISECONDS,
  });

/**
 * The newest raw frame of the own Game Telemetry: each field that the game
 * sends with its official name, also the fields that the states do not use.
 * Only for the own data (see `readOwnLatestRawFrame()` of the application
 * package).
 */
export const RawFrameSection = () => {
  const query = useRawFrameQuery();

  return (
    <Tile
      id={INSPECTOR_SECTION_IDS.rawFrame}
      heading="Rohdaten"
      childrenClassName="flex flex-col gap-4"
    >
      <RawFrameContent query={query} />
    </Tile>
  );
};

interface RawFrameContentProps {
  readonly query: ReturnType<typeof useRawFrameQuery>;
}

const RawFrameContent = ({ query }: RawFrameContentProps) => {
  if (query.isPending)
    return (
      <p className="animate-pulse text-sm text-neutral-500">Wird geladen …</p>
    );

  // A failed refresh keeps the last frame, the next one tries again
  if (query.isError && !query.data)
    return (
      <QueryErrorNote
        error={query.error}
        fallbackText="Die Rohdaten konnten nicht geladen werden."
        onRetry={() => void query.refetch()}
      />
    );

  const { frame } = query.data;
  if (!frame) return <p className="text-sm text-neutral-500">Keine Rohdaten</p>;

  return (
    <>
      <dl className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-400">
        <MetaItem label="Beobachtet">
          {formatTimeWithSeconds(frame.observedAt)}
        </MetaItem>
        <MetaItem label="Environment">
          {frame.gameEnvironment ?? "Unbekannt"}
        </MetaItem>
        <MetaItem label="Build">{frame.gameBuild ?? "Unbekannt"}</MetaItem>
        <MetaItem label="Version">{frame.gameVersion ?? "Unbekannt"}</MetaItem>
      </dl>

      {frame.decodeError !== null && (
        <Note
          type="warning"
          message={`Dieser Frame lässt sich nicht lesen: ${frame.decodeError}`}
        />
      )}

      {frame.fields.length > 0 && (
        <div className="grid gap-x-8 lg:grid-cols-2">
          {splitInHalves(frame.fields).map(
            (fields, index) =>
              fields.length > 0 && (
                <table
                  key={index}
                  className="w-full table-fixed self-start text-sm"
                >
                  <thead>
                    <tr className="text-left text-xs text-neutral-500">
                      <th scope="col" className="w-20 pb-1 font-normal sm:w-24">
                        Pfad
                      </th>
                      <th
                        scope="col"
                        className="w-2/5 pb-1 font-normal sm:w-[45%]"
                      >
                        Feld
                      </th>
                      {/* A phone has no space for the type */}
                      <th
                        scope="col"
                        className="hidden w-20 pb-1 font-normal sm:table-cell"
                      >
                        Typ
                      </th>
                      <th scope="col" className="pb-1 font-normal">
                        Wert
                      </th>
                    </tr>
                  </thead>

                  <tbody className="font-mono">
                    {fields.map((field) => (
                      <tr key={field.path} className="border-t border-white/5">
                        <td className="py-0.5 pr-4 align-top wrap-break-word text-neutral-500">
                          <BreakableName name={field.path} />
                        </td>
                        <td className="py-0.5 pr-4 align-top wrap-break-word text-neutral-400">
                          {field.name && (
                            <FieldName
                              name={field.name}
                              description={getRawFieldDescription(field.name)}
                            />
                          )}
                        </td>
                        <td className="hidden py-0.5 pr-4 align-top text-neutral-500 sm:table-cell">
                          <BreakableName name={field.kind} />
                        </td>
                        <td className="py-0.5 align-top wrap-break-word">
                          {field.kind === RawFrameFieldKind.Text ? (
                            <BreakableName name={field.value} />
                          ) : (
                            formatFieldValue(field)
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ),
          )}
        </div>
      )}
    </>
  );
};

/** A wide screen shows the first half on the left, the second on the right */
const splitInHalves = <Item,>(items: readonly Item[]) => {
  const half = Math.ceil(items.length / 2);
  return [items.slice(0, half), items.slice(half)];
};

interface MetaItemProps {
  readonly label: string;
  readonly children: string;
}

const MetaItem = ({ label, children }: MetaItemProps) => (
  <div className="flex gap-1">
    <dt>{label}:</dt>
    <dd className="text-neutral-300">{children}</dd>
  </div>
);
