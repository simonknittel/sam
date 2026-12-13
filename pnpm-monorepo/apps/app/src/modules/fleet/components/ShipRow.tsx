import { TRow } from "@/modules/common/components/Table";
import type { TableColumn } from "@/modules/common/components/TableTile";
import { VariantStatus, type Ship } from "@sam-monorepo/database/client";
import { FaRegCheckCircle } from "react-icons/fa";
import { FaRegCircleXmark } from "react-icons/fa6";
import type { ShipVariant } from "../queries/shipQuery";
import { ACQUISITION_SOURCE_LABEL } from "../utils/acquisitionSourceLabel";
import { DeleteShip } from "./DeleteShip";
import { EditableShipAcquisitionSource } from "./EditableShipAcquisitionSource";
import { EditableShipName } from "./EditableShipName";
import { EditableShipNote } from "./EditableShipNote";
import { VariantTagBadge } from "./VariantTagBadge";
import { VariantWithLogo } from "./VariantWithLogo";

export interface ShipRowData {
  readonly id: Ship["id"];
  readonly name: Ship["name"];
  readonly acquisitionSource: Ship["acquisitionSource"];
  readonly note: Ship["note"];
  readonly deletedAt?: Date | null;
  readonly variant: ShipVariant;
}

const COLUMNS: TableColumn[] = [
  { key: "ship", label: "Schiff", track: "256px", minWidth: 256 },
  { key: "name", label: "Name", track: "200px", minWidth: 200 },
  { key: "source", label: "Herkunft", track: "160px", minWidth: 160 },
  { key: "note", label: "Notiz", track: "minmax(200px,1fr)", minWidth: 200 },
  { key: "tags", label: "Tags", track: "minmax(200px,1fr)", minWidth: 200 },
  {
    key: "status",
    label: "Status",
    track: "80px",
    minWidth: 80,
    headerClassName: "text-center",
  },
];

const ACTIONS_COLUMN: TableColumn = {
  key: "actions",
  label: "Aktionen",
  track: "80px",
  minWidth: 80,
  headerClassName: "text-center",
};

export const getShipColumns = (editable: boolean) =>
  editable ? [...COLUMNS, ACTIONS_COLUMN] : COLUMNS;

interface Props {
  readonly ship: ShipRowData;
  readonly editable: boolean;
}

export const ShipRow = ({ ship, editable }: Props) => {
  return (
    <TRow>
      <td className="overflow-hidden">
        <VariantWithLogo
          variant={ship.variant}
          manufacturer={ship.variant.series.manufacturer}
          ship={ship}
          fullWidth
        />
      </td>

      {editable ? (
        <td className="overflow-hidden">
          {ship.deletedAt ? (
            ship.name
          ) : (
            <EditableShipName
              key={ship.id}
              shipId={ship.id}
              name={ship.name || ""}
              className="[&>button]:text-left"
            />
          )}
        </td>
      ) : (
        <td title={ship.name || undefined} className="truncate">
          {ship.name || null}
        </td>
      )}

      <td className="overflow-hidden">
        {editable && !ship.deletedAt ? (
          <EditableShipAcquisitionSource
            key={ship.id}
            shipId={ship.id}
            acquisitionSource={ship.acquisitionSource}
            className="[&>button]:text-left"
          />
        ) : ship.acquisitionSource ? (
          ACQUISITION_SOURCE_LABEL[ship.acquisitionSource]
        ) : (
          "-"
        )}
      </td>

      {editable && !ship.deletedAt ? (
        <td className="overflow-hidden">
          <EditableShipNote
            key={ship.id}
            shipId={ship.id}
            note={ship.note || ""}
            className="[&>button]:text-left"
          />
        </td>
      ) : (
        <td
          title={ship.note || undefined}
          className="line-clamp-2 wrap-break-word"
        >
          {ship.note}
        </td>
      )}

      <td className="overflow-hidden">
        <div className="flex flex-wrap gap-1 overflow-hidden">
          {ship.variant.tags
            .toSorted((a, b) => a.key.localeCompare(b.key))
            .map((tag) => (
              <VariantTagBadge key={tag.id} tag={tag} />
            ))}
        </div>
      </td>

      <td className="flex justify-center overflow-hidden">
        {ship.variant.status === VariantStatus.FLIGHT_READY && (
          <FaRegCheckCircle title="Flight ready" />
        )}
        {ship.variant.status === VariantStatus.NOT_FLIGHT_READY && (
          <FaRegCircleXmark
            title="Nicht flight ready"
            className="text-brand-red-500"
          />
        )}
      </td>

      {editable && (
        <td className="flex justify-center overflow-hidden">
          {!ship.deletedAt && (
            <DeleteShip
              ship={{
                id: ship.id,
                name: ship.name,
                variant: ship.variant,
              }}
            />
          )}
        </td>
      )}
    </TRow>
  );
};
