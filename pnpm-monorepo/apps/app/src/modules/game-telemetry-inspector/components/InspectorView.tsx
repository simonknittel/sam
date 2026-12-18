"use client";

import { SidebarLayout } from "@/modules/common/components/layouts/SidebarLayout";
import {
  TableOfContents,
  type TableOfContentsItem,
} from "@/modules/common/components/layouts/SidebarLayout/TableOfContents";
import Note from "@/modules/common/components/Note";
import { Tile } from "@/modules/common/components/Tile";
import { ActionRequestList } from "@/modules/remote-control-program/components/action-log/ActionRequestList";
import { CAPABILITY_LABELS } from "@/modules/remote-control-program/components/sharing-popover/catalogTexts";
import {
  getCitizenDisplayName,
  STATE_CAPABILITY_IDS,
} from "@sam-monorepo/domain";
import { FaListUl } from "react-icons/fa";
import { useQueryStates } from "nuqs";
import { useEffect } from "react";
import {
  findListedOwner,
  type InspectorOwners,
} from "../utils/inspectorOwners";
import {
  getStateSectionId,
  INSPECTOR_SECTION_IDS,
} from "../utils/inspectorSections";
import { inspectorSearchParams } from "../utils/inspectorSearchParams";
import { ActionsSection } from "./ActionsSection";
import { CitizenSelect } from "./CitizenSelect";
import { RawFrameSection } from "./RawFrameSection";
import { StateDataSection } from "./StateDataSection";

interface Props {
  readonly owners: InspectorOwners;
}

/**
 * The data, the raw data and the actions of the selected citizen. The raw
 * data only for the own citizen, the actions only with a grant for actions.
 */
export const InspectorView = ({ owners }: Props) => {
  const [searchParams, setSearchParams] = useQueryStates(inspectorSearchParams);
  const ownerCitizenId = searchParams.citizen ?? owners.viewer.id;
  const isOwn = ownerCitizenId === owners.viewer.id;
  const owner = findListedOwner(owners, ownerCitizenId);

  /** A copy of the URL also shows the own data to a different viewer */
  useEffect(() => {
    if (searchParams.citizen === null)
      void setSearchParams({ citizen: owners.viewer.id });
  }, [owners.viewer.id, searchParams.citizen, setSearchParams]);

  const renderContent = () => {
    if (!owner)
      return (
        <Note
          type="info"
          message="Die Game Telemetry dieses Citizens kannst du nicht sehen."
        />
      );

    const ownerName = getCitizenDisplayName({
      ...owner.citizen,
      deletedAt: null,
    });

    return (
      <>
        <StateDataSection ownerCitizenId={ownerCitizenId} />

        {isOwn && <RawFrameSection />}

        {owner.actionNames.length > 0 && (
          <div className="grid items-start gap-0.5 xl:grid-cols-[3fr_2fr]">
            <ActionsSection
              key={ownerCitizenId}
              ownerCitizenId={ownerCitizenId}
              actionNames={owner.actionNames}
            />

            <Tile
              id={INSPECTOR_SECTION_IDS.actionLog}
              heading="Protokoll"
              subheading={
                isOwn
                  ? "In deinem Spiel, von dir und anderen"
                  : "Nur deine Aktionen bei diesem Citizen"
              }
            >
              <ActionRequestList
                key={ownerCitizenId}
                ownerCitizenId={ownerCitizenId}
                viewerCitizenId={owners.viewer.id}
                emptyText={
                  isOwn
                    ? "In deinem Spiel wurden bisher keine Aktionen ausgelöst."
                    : `Du hast bei ${ownerName} bisher keine Aktionen ausgelöst.`
                }
              />
            </Tile>
          </div>
        )}
      </>
    );
  };

  const content = (
    <div className="flex flex-col gap-0.5">
      <div className="flex flex-wrap items-end gap-4 rounded-primary bg-secondary p-2">
        <CitizenSelect
          owners={owners}
          value={ownerCitizenId}
          onChange={(citizenId) => void setSearchParams({ citizen: citizenId })}
        />
      </div>

      {renderContent()}
    </div>
  );

  if (!owner) return content;

  return (
    <SidebarLayout
      sidebar={
        <TableOfContents
          items={getTableOfContentsItems({
            isOwn,
            canRequestActions: owner.actionNames.length > 0,
          })}
        />
      }
      mobileToggleLabel="Inhalt"
      mobileToggleIcon={<FaListUl />}
      isSticky
    >
      {content}
    </SidebarLayout>
  );
};

interface TableOfContentsOptions {
  readonly isOwn: boolean;
  readonly canRequestActions: boolean;
}

/** The sections that the page shows for the selected citizen */
const getTableOfContentsItems = ({
  isOwn,
  canRequestActions,
}: TableOfContentsOptions): TableOfContentsItem[] => [
  {
    id: INSPECTOR_SECTION_IDS.data,
    label: "Daten",
    items: STATE_CAPABILITY_IDS.map((capabilityId) => ({
      id: getStateSectionId(capabilityId),
      label: CAPABILITY_LABELS[capabilityId],
    })),
  },
  ...(isOwn ? [{ id: INSPECTOR_SECTION_IDS.rawFrame, label: "Rohdaten" }] : []),
  ...(canRequestActions
    ? [
        // Without the categories: a sidebar that is taller than the window
        // would take the scrolling of the page (see `SidebarLayout`)
        { id: INSPECTOR_SECTION_IDS.actions, label: "Aktionen" },
        { id: INSPECTOR_SECTION_IDS.actionLog, label: "Protokoll" },
      ]
    : []),
];
