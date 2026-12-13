import { CitizenAvatarSize } from "@/modules/common/components/CitizenAvatarSize";
import { CitizenLink } from "@/modules/common/components/CitizenLink";
import { TRow } from "@/modules/common/components/Table";
import type { TableColumn } from "@/modules/common/components/TableTile";
import { type Citizen, type Ship } from "@sam-monorepo/database/client";
import type { VariantDetail } from "./VariantDetailHeader";
import { VariantPopover } from "./VariantPopover";

export interface VariantShipRowData {
  readonly id: Ship["id"];
  readonly ownerId: Ship["ownerId"];
  readonly name: Ship["name"];
  readonly acquisitionSource: Ship["acquisitionSource"];
  readonly note: Ship["note"];
  readonly owner: {
    readonly handle: Citizen["handle"];
    readonly deletedAt: Citizen["deletedAt"];
  };
}

export const VARIANT_SHIP_COLUMNS: TableColumn[] = [
  { key: "citizen", label: "Citizen", track: "160px", minWidth: 160 },
  { key: "name", label: "Name", track: "256px", minWidth: 256 },
];

interface Props {
  readonly ship: VariantShipRowData;
  readonly variant: VariantDetail;
}

export const VariantShipRow = ({ ship, variant }: Props) => {
  /** See `VariantWithLogo` */
  const popoverVariant = { id: variant.id, name: variant.name };
  const popoverManufacturer = {
    name: variant.series.manufacturer.name,
    image: variant.series.manufacturer.image,
  };

  return (
    <TRow>
      <td className="overflow-hidden">
        <CitizenLink
          citizen={{
            id: ship.ownerId,
            handle: ship.owner.handle,
            deletedAt: ship.owner.deletedAt,
          }}
          avatarSize={CitizenAvatarSize.Row}
          className="block rounded-secondary p-2 hover:bg-white/10 hover:no-underline! focus-visible:bg-white/10"
        />
      </td>

      <td className="overflow-hidden">
        {ship.name && (
          <VariantPopover
            variant={popoverVariant}
            manufacturer={popoverManufacturer}
            ship={ship}
            triggerClassName="max-w-full cursor-pointer underline decoration-dotted underline-offset-4 hover:text-interaction-500 focus-visible:text-interaction-500 active:text-interaction-300"
          >
            <span className="block truncate" title={ship.name}>
              {ship.name}
            </span>
          </VariantPopover>
        )}
      </td>
    </TRow>
  );
};
