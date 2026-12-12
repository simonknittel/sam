"use client";

import { parseAsArrayOf, parseAsString, useQueryState } from "nuqs";
import { AppFilterKey, matchesAppFilter } from "../utils/appFilters";
import { groupByFeatured } from "../utils/groupByFeatured";
import { AppKind, type AppLink } from "../utils/types";
import { AppTile } from "./AppTile";
import { AppTileGrid } from "./AppTileGrid";
import { Filters } from "./Filters";
import { RedactedAppTile } from "./RedactedAppTile";

/**
 * The widest grid has six columns (see AppTileGrid), thus the first six tiles
 * fill at least the first row on each viewport.
 */
const ABOVE_THE_FOLD_TILE_COUNT = 6;

interface Props {
  readonly allApps: readonly AppLink[];
}

export const AppsOverview = ({ allApps }: Props) => {
  const [selectedTags, setSelectedTags] = useQueryState(
    "tag",
    parseAsArrayOf(parseAsString).withDefault([AppFilterKey.All]),
  );

  const { featured, other } = groupByFeatured(allApps);

  const filteredApps = allApps.filter((app) =>
    matchesAppFilter(app, selectedTags),
  );

  return (
    <>
      <Filters
        appLinks={allApps}
        selectedTags={selectedTags}
        setSelectedTags={setSelectedTags}
        className="mb-4"
      />

      {selectedTags.includes(AppFilterKey.All) ? (
        <>
          <AppTileGrid>
            {featured?.map((app, index) => (
              <OverviewTile
                key={app.name}
                app={app}
                isAboveTheFold={index < ABOVE_THE_FOLD_TILE_COUNT}
              />
            ))}
          </AppTileGrid>

          <AppTileGrid className="mt-8">
            {other?.map((app, index) => (
              <OverviewTile
                key={app.name}
                app={app}
                isAboveTheFold={
                  (featured?.length ?? 0) + index < ABOVE_THE_FOLD_TILE_COUNT
                }
              />
            ))}
          </AppTileGrid>
        </>
      ) : (
        <AppTileGrid>
          {filteredApps
            .toSorted((first, second) => first.name.localeCompare(second.name))
            .map((app, index) => (
              <OverviewTile
                key={app.name}
                app={app}
                isAboveTheFold={index < ABOVE_THE_FOLD_TILE_COUNT}
              />
            ))}
        </AppTileGrid>
      )}
    </>
  );
};

interface OverviewTileProps {
  readonly app: AppLink;
  readonly isAboveTheFold: boolean;
}

const OverviewTile = ({ app, isAboveTheFold }: OverviewTileProps) => {
  if (app.kind === AppKind.Redacted) return <RedactedAppTile name={app.name} />;

  return <AppTile app={app} isAboveTheFold={isAboveTheFold} />;
};
