"use client";

import { SkeletonTile } from "@/modules/common/components/SkeletonTile";
import { QueryErrorNote } from "@/modules/remote-control-program/components/QueryErrorNote";
import { api } from "@/trpc/react";
import { InspectorView } from "./InspectorView";

/**
 * The consumer app that shows all states and actions of the Game Telemetry
 * (see "Game Telemetry Inspector" of
 * `docs/architecture/remote-control-program/README.md`). It loads the
 * citizens first.
 */
export const GameTelemetryInspector = () => {
  const ownersQuery = api.gameTelemetryInspector.listOwners.useQuery(
    undefined,
    { retry: false },
  );

  if (ownersQuery.isPending)
    return (
      <div className="flex flex-col gap-0.5">
        <SkeletonTile className="h-16" />
        <SkeletonTile className="h-96" />
      </div>
    );

  if (ownersQuery.isError)
    return (
      <QueryErrorNote
        error={ownersQuery.error}
        fallbackText="Der Game Telemetry Inspector konnte nicht geladen werden."
        onRetry={() => void ownersQuery.refetch()}
      />
    );

  return <InspectorView owners={ownersQuery.data} />;
};
