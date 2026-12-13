import { useAuthentication } from "@/modules/auth/hooks/useAuthentication";
import { AccordeonToggle } from "@/modules/common/components/Accordeon";
import { CitizenAvatarSize } from "@/modules/common/components/CitizenAvatarSize";
import { CitizenLink } from "@/modules/common/components/CitizenLink";
import { DragHandle } from "@/modules/common/components/DragHandle";
import { EditableInput } from "@/modules/common/components/form/EditableInput";
import {
  TreeDropIndicator,
  useSortableTreeItem,
} from "@/modules/common/components/SortableTree";
import { TreeDropPosition } from "@/modules/common/utils/sortableTree";
import { VariantWithLogo } from "@/modules/fleet/components/VariantWithLogo";
import type { VariantCatalog } from "@/modules/fleet/queries/getVariantCatalog";
import type {
  EventLineupCitizen,
  EventPositionTreeRow,
  EventTemplatePosition,
} from "@sam-monorepo/application";
import type { Ship } from "@sam-monorepo/database/client";
import { LINEUP_MAX_DEPTH } from "@sam-monorepo/domain";
import clsx from "clsx";
import { updateEventPositionName } from "../actions/updateEventPositionName";
import { checkRequirements } from "../utils/checkRequirements";
import { EventContainerKind } from "../utils/eventContainer";
import { getLiveStatusCitizen } from "../utils/lineupLiveStatusCitizens";
import { CopyEventPositionButton } from "./CopyEventPositionButton";
import { CreateOrUpdateEventPosition } from "./CreateOrUpdateEventPosition";
import { DeleteEventPosition } from "./DeleteEventPosition";
import { DuplicateEventPositionButton } from "./DuplicateEventPositionButton";
import { LineupLiveStatusCell } from "./LineupLiveStatus/LineupLiveStatusCell";
import { useIsLineupLiveStatusShown } from "./LineupLiveStatus/LineupLiveStatusProvider";
import { useLineupOrder } from "./LineupOrderContext/Context";
import { useLineupVisibility } from "./LineupVisibilityContext";
import { PasteEventPositionButton } from "./PasteEventPositionButton";
import {
  getRequiredRolesHeading,
  PositionRequiredRoles,
} from "./PositionRequiredRoles";
import { PositionVariants } from "./PositionVariants";
import { ToggleEventPositionApplicationForCurrentUser } from "./ToggleEventPositionApplicationForCurrentUser";
import { UpdateEventPositionCitizenId } from "./UpdateEventPositionCitizenId";

/**
 * `applications` and `citizen` are optional because a template blueprint's
 * positions can never have either — its query omits both joins rather than
 * always resolving them to nothing.
 */
export type PositionType = Omit<EventTemplatePosition, "childPositions"> &
  Partial<Pick<EventPositionTreeRow, "applications" | "citizen">> & {
    childPositions?: PositionType[];
  };

interface Props {
  readonly className?: string;
  readonly position: PositionType;
  readonly showManage?: boolean;
  readonly showCopy?: boolean;
  readonly variantCatalog: VariantCatalog;
  readonly myShips: readonly Pick<Ship, "variantId">[];
  readonly myRoleIds: readonly string[];
  readonly allEventCitizens: EventLineupCitizen[];
  readonly showActions?: boolean;
  readonly groupLevel: number;
}

export const Position = ({
  className,
  position,
  showManage,
  showCopy,
  variantCatalog,
  myShips,
  myRoleIds,
  allEventCitizens,
  showActions,
  groupLevel,
}: Props) => {
  const authentication = useAuthentication();
  if (!authentication) throw new Error("Unauthorized");

  const { container } = useLineupOrder();
  const { rowRef, handleProps, isDragging, dropPosition } = useSortableTreeItem(
    position.id,
  );
  /**
   * A template blueprint is never staffed: it has no participants to
   * apply and nobody to assign, so both columns stay out of its lineup.
   */
  const supportsStaffing = container.kind === EventContainerKind.Event;
  const isLiveStatusColumnShown =
    useIsLineupLiveStatusShown() && supportsStaffing;
  const liveStatusCitizen = getLiveStatusCitizen(position);

  const { openItems, open, close } = useLineupVisibility();
  const isOpen = openItems.includes(position.id);

  const hasCurrentUserAlreadyApplied = position.applications?.some(
    (application) =>
      application.citizen.id === authentication.session.entity?.id,
  );

  const handleToggleOpen = () => {
    if (isOpen) {
      close(position.id);
    } else {
      open(position.id);
    }
  };

  const {
    doesCurrentUserSatisfyRequirements,
    citizensSatisfyingRequirements,
    citizensNotSatisfyingRequirements,
    applicationsSatisfyingRequirements,
    applicationsNotSatisfyingRequirements,
  } = checkRequirements(position, myShips, myRoleIds, allEventCitizens);

  const isCurrentUserEventCitizen = allEventCitizens.some(
    (citizen) => citizen.citizen.id === authentication.session.entity?.id,
  );

  return (
    <div
      className={clsx(
        "@container relative",
        {
          "opacity-50": isDragging,
        },
        className,
      )}
    >
      {/* The row and its details, without the child positions */}
      <div ref={rowRef} className="relative">
        {(dropPosition === TreeDropPosition.Before ||
          dropPosition === TreeDropPosition.Inside) && (
          <TreeDropIndicator position={dropPosition} />
        )}

        <div
          className={clsx("flex items-stretch gap-2", {
            "tile-accent-surface": position.backgroundColor,
            "bg-secondary": !position.backgroundColor,
          })}
          style={
            position.backgroundColor
              ? { "--tile-accent-color": position.backgroundColor }
              : undefined
          }
        >
          {showManage && (
            <DragHandle
              label={`"${position.name}" verschieben`}
              className="border-r border-white/10 px-2 hover:bg-white/5 focus-visible:bg-white/5 active:bg-white/10"
              iconClassName="text-brand-red-500"
              {...handleProps}
            />
          )}

          <div
            className={clsx("flex flex-1 flex-col gap-2 @3xl:grid", {
              "@3xl:grid-cols-[1fr_96px_256px_256px]": isLiveStatusColumnShown,
              "@3xl:grid-cols-[1fr_256px_256px]":
                supportsStaffing && !isLiveStatusColumnShown,
              "@3xl:grid-cols-[1fr_256px]": !supportsStaffing,
            })}
          >
            <div className="flex flex-col justify-center overflow-hidden pl-2">
              <h3
                className={clsx("font-mono text-xs text-white/40 uppercase", {
                  "sr-only": !isOpen,
                })}
              >
                Name
              </h3>

              {showManage ? (
                <span
                  className={clsx({
                    "text-2xl": position.fontSize === "large",
                  })}
                  style={{
                    color: position.textColor || undefined,
                  }}
                >
                  <EditableInput
                    rowId={position.id}
                    columnName="name"
                    initialValue={position.name}
                    action={updateEventPositionName}
                    className="font-bold"
                  />
                </span>
              ) : (
                <p
                  className={clsx("truncate font-bold", {
                    "text-2xl": position.fontSize === "large",
                  })}
                  title={position.name}
                  style={{
                    color: position.textColor || undefined,
                  }}
                >
                  {position.name}
                </p>
              )}
            </div>

            {/* The option "Live-Status anzeigen" off hides the column of this
              position. The empty cell keeps the grid of the wide row, and the narrow row
              shows nothing. */}
            {isLiveStatusColumnShown && !position.showLiveStatus && (
              <div className="hidden @3xl:block" />
            )}

            {isLiveStatusColumnShown && position.showLiveStatus && (
              <div className="flex flex-col justify-center py-1">
                <h3
                  className={clsx("font-mono text-xs text-white/40 uppercase", {
                    "sr-only": !isOpen,
                  })}
                >
                  Live-Status
                </h3>

                {liveStatusCitizen ? (
                  <LineupLiveStatusCell citizen={liveStatusCitizen} />
                ) : (
                  <p className="text-neutral-500">-</p>
                )}
              </div>
            )}

            <div className="flex flex-col justify-center py-1">
              <h3
                className={clsx("font-mono text-xs text-white/40 uppercase", {
                  "sr-only": !isOpen,
                })}
              >
                Erforderliches Schiff
              </h3>
              {position.requiredVariants.length <= 0 && (
                <p className="text-neutral-500">-</p>
              )}
              {position.requiredVariants.length === 1 && (
                <VariantWithLogo
                  key={position.requiredVariants[0].id}
                  variant={position.requiredVariants[0].variant}
                  manufacturer={
                    position.requiredVariants[0].variant.series.manufacturer
                  }
                  size={32}
                />
              )}
              {position.requiredVariants.length > 1 && (
                <PositionVariants position={position} />
              )}
            </div>

            {supportsStaffing && (
              <div className="flex flex-col justify-center py-1">
                <h3
                  className={clsx("font-mono text-xs text-white/40 uppercase", {
                    "sr-only": !isOpen,
                  })}
                >
                  Citizen
                </h3>

                {showManage ? (
                  <UpdateEventPositionCitizenId
                    position={position}
                    className="mt-1"
                    citizensSatisfyingRequirements={
                      citizensSatisfyingRequirements
                    }
                    citizensNotSatisfyingRequirements={
                      citizensNotSatisfyingRequirements
                    }
                    applicationsSatisfyingRequirements={
                      applicationsSatisfyingRequirements
                    }
                    applicationsNotSatisfyingRequirements={
                      applicationsNotSatisfyingRequirements
                    }
                  />
                ) : position.citizen ? (
                  <CitizenLink
                    citizen={position.citizen}
                    avatarSize={CitizenAvatarSize.Row}
                  />
                ) : (
                  <p className="text-neutral-500">-</p>
                )}
              </div>
            )}
          </div>

          <AccordeonToggle onClick={handleToggleOpen} isOpen={isOpen} />
        </div>

        {isOpen && (
          <div className="border-t border-white/10 bg-secondary">
            <div className="flex flex-col gap-4 p-4 @3xl:flex-row @3xl:gap-2">
              <div className="flex flex-1 flex-col">
                <h3 className="font-mono text-xs text-white/40 uppercase">
                  Beschreibung
                </h3>
                {position.description ? (
                  <p className="whitespace-pre-wrap">{position.description}</p>
                ) : (
                  <p className="text-neutral-500">-</p>
                )}
              </div>

              <div className="flex flex-1 flex-col">
                <h3 className="font-mono text-xs text-white/40 uppercase">
                  {getRequiredRolesHeading(position)}
                </h3>
                <PositionRequiredRoles position={position} className="mt-1" />
              </div>
            </div>

            {((supportsStaffing && showActions) || showManage || showCopy) && (
              <div className="flex border-t border-white/10 p-2">
                {showManage && (
                  <div className="flex items-center justify-center gap-2">
                    {groupLevel < LINEUP_MAX_DEPTH && (
                      <CreateOrUpdateEventPosition
                        container={container}
                        parentPositionId={position.id}
                        variantCatalog={variantCatalog}
                        className="flex-none"
                      />
                    )}
                    <DuplicateEventPositionButton
                      position={position}
                      className="flex-none"
                    />
                    <CopyEventPositionButton
                      position={position}
                      className="flex-none"
                    />
                    <PasteEventPositionButton
                      position={position}
                      groupLevel={groupLevel}
                      className="flex-none"
                    />
                    <CreateOrUpdateEventPosition
                      position={position}
                      variantCatalog={variantCatalog}
                      className="flex-none"
                    />
                    <DeleteEventPosition
                      position={position}
                      className="flex-none"
                    />
                  </div>
                )}

                {!showManage && showCopy && (
                  <CopyEventPositionButton
                    position={position}
                    className="flex-none"
                  />
                )}

                {supportsStaffing && (
                  <div className="ml-auto">
                    <ToggleEventPositionApplicationForCurrentUser
                      position={position}
                      hasCurrentUserAlreadyApplied={
                        hasCurrentUserAlreadyApplied
                      }
                      doesCurrentUserSatisfyRequirements={
                        doesCurrentUserSatisfyRequirements
                      }
                      showDiscordWarning={!isCurrentUserEventCitizen}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {position.childPositions && position.childPositions.length > 0 && (
        <div className="mt-px flex flex-col gap-px pl-4 lg:pl-8">
          {position.childPositions.map((position) => (
            <Position
              key={position.id}
              position={position}
              showManage={showManage}
              showCopy={showCopy}
              variantCatalog={variantCatalog}
              myShips={myShips}
              myRoleIds={myRoleIds}
              allEventCitizens={allEventCitizens}
              showActions={showActions}
              groupLevel={groupLevel + 1}
            />
          ))}
        </div>
      )}

      {dropPosition === TreeDropPosition.After && (
        <TreeDropIndicator position={dropPosition} />
      )}
    </div>
  );
};
