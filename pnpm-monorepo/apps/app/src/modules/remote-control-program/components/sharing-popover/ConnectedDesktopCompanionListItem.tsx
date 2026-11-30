import { formatDate } from "@/modules/common/utils/formatDate";
import type { OwnRuntime } from "@sam-monorepo/application";
import {
  CAPABILITY_CATALOG,
  CONNECTOR_CATALOG,
  type AnnounceContent,
} from "@sam-monorepo/domain";
import { getSharedCapabilityIds } from "../../utils/sharedCapabilities";
import { CONNECTOR_LABELS } from "./catalogTexts";

interface Props {
  readonly runtime: OwnRuntime;
}

/** A connected desktop companion of the owner, from its presence */
export const ConnectedDesktopCompanionListItem = ({ runtime }: Props) => {
  return (
    <li className="flex flex-col gap-0.5 py-2 text-sm">
      <span className="flex items-center gap-2">
        <span
          aria-hidden
          className="size-2 flex-none rounded-full bg-green-500"
        />
        Online seit {formatDate(runtime.connectedAt)}
      </span>

      <p className="text-xs text-neutral-500">
        Version {runtime.runtimeVersion} · Aktive Connectors:{" "}
        {getActiveConnectorsText(runtime.announcement)}
      </p>

      <OutdatedConnectorsNote announcement={runtime.announcement} />
    </li>
  );
};

type AnnouncedConnector = AnnounceContent["connectors"][number];

/** A connector is active when at least one of its capabilities leaves the machine */
const getActiveConnectors = (announcement: AnnounceContent) => {
  const sharedCapabilityIds = getSharedCapabilityIds(announcement);

  return announcement.connectors.filter((connector) =>
    connector.capabilities.some((capability) =>
      sharedCapabilityIds.has(capability.id),
    ),
  );
};

const getActiveConnectorsText = (announcement: AnnounceContent | null) => {
  if (!announcement) return "Wird geladen …";

  return (
    getActiveConnectors(announcement)
      .map((connector) => CONNECTOR_LABELS[connector.id])
      .join(", ") || "Keine"
  );
};

/** The relay service refuses the uploads of an older version */
const isOutdated = (connector: AnnouncedConnector) =>
  connector.version < CONNECTOR_CATALOG[connector.id].version ||
  connector.capabilities.some(
    (capability) =>
      capability.version < CAPABILITY_CATALOG[capability.id].version,
  );

interface OutdatedConnectorsNoteProps {
  readonly announcement: AnnounceContent | null;
}

const OutdatedConnectorsNote = ({
  announcement,
}: OutdatedConnectorsNoteProps) => {
  if (!announcement) return null;

  const outdatedConnectors =
    getActiveConnectors(announcement).filter(isOutdated);
  if (outdatedConnectors.length === 0) return null;

  return (
    <p className="text-xs text-amber-400">
      Veraltet:{" "}
      {outdatedConnectors
        .map((connector) => CONNECTOR_LABELS[connector.id])
        .join(", ")}
      . Aktualisiere den Desktop Companion, sonst nimmt SAM die Daten dieser
      Connectors nicht an.
    </p>
  );
};
