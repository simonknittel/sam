"use client";

import { QueryErrorNote } from "@/modules/auec-wallet/components/QueryErrorNote";
import { BreakableName } from "@/modules/common/components/BreakableName";
import Note from "@/modules/common/components/Note";
import { Tile } from "@/modules/common/components/Tile";
import { CAPABILITY_LABELS } from "@/modules/remote-control-program/components/sharing-popover/catalogTexts";
import { api, type RouterOutputs } from "@/trpc/react";
import { RawFrameFieldKind } from "@sam-monorepo/domain";
import { formatTimeWithSeconds } from "../utils/formatTimeWithSeconds";
import { INSPECTOR_SECTION_IDS } from "../utils/inspectorSections";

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
 * The relay stores about one raw frame each second. The query reads the
 * newest one through an index (see `RemoteControlProgramRawFrame`).
 */
const REFRESH_INTERVAL_MILLISECONDS = 2_000;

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
                      <th scope="col" className="w-[36%] pb-1 font-normal">
                        Feld
                      </th>
                      <th scope="col" className="w-[28%] pb-1 font-normal">
                        Label
                      </th>
                      <th scope="col" className="w-20 pb-1 font-normal">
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
                        <td className="py-0.5 pr-4 align-top wrap-break-word text-neutral-400">
                          <RawFieldName name={field.name} path={field.path} />
                        </td>
                        {/* The place in the values of the states, as "Daten" shows it */}
                        <td
                          className="py-0.5 pr-4 align-top wrap-break-word text-neutral-500"
                          title={
                            field.label
                              ? CAPABILITY_LABELS[field.label.capabilityId]
                              : undefined
                          }
                        >
                          {field.label && (
                            <BreakableName name={field.label.path} />
                          )}
                        </td>
                        <td className="py-0.5 pr-4 align-top text-neutral-500">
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

interface RawFieldNameProps {
  /** Null for a field that the official definitions do not know */
  readonly name: string | null;
  /** The field numbers, for example `3.2.10.1` */
  readonly path: string;
}

/** The official name of the field, then its field numbers */
const RawFieldName = ({ name, path }: RawFieldNameProps) =>
  name === null ? (
    path
  ) : (
    <>
      <BreakableName name={name} />{" "}
      <span className="text-xs whitespace-nowrap text-neutral-600">{path}</span>
    </>
  );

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
