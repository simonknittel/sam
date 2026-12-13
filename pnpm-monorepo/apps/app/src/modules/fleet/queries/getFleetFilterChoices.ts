import type { Citizen, Manufacturer } from "@sam-monorepo/database/client";
import { cache } from "react";
import { getCitizenFleetVariantTags } from "./getCitizenFleetVariantTags";
import { getManufacturers } from "./getManufacturers";
import { getMyFleetVariantTags } from "./getMyFleetVariantTags";
import { getOrgFleetVariantTags } from "./getOrgFleetVariantTags";
import type { VariantTagBadgeItem } from "./shipQuery";

const toFleetFilterChoices = (
  variantTags: readonly VariantTagBadgeItem[],
  manufacturers: readonly Manufacturer[],
) => ({
  variantTags: variantTags.map((tag) => ({
    value: tag.id,
    label: tag.value,
    group: tag.key,
  })),
  manufacturerIds: manufacturers.map((manufacturer) => ({
    value: manufacturer.id,
    label: manufacturer.name,
  })),
});

export type FleetFilterChoices = ReturnType<typeof toFleetFilterChoices>;

/** For the sidebar and the table of my ships */
export const getMyFleetFilterChoices = cache(async () => {
  const [variantTags, manufacturers] = await Promise.all([
    getMyFleetVariantTags(),
    getManufacturers(),
  ]);

  return toFleetFilterChoices(variantTags, manufacturers);
});

/** For the sidebar and the table of the fleet of a citizen */
export const getCitizenFleetFilterChoices = cache(
  async (citizenId: Citizen["id"]) => {
    const [variantTags, manufacturers] = await Promise.all([
      getCitizenFleetVariantTags(citizenId),
      getManufacturers(),
    ]);

    return toFleetFilterChoices(variantTags, manufacturers);
  },
);

/** For the sidebar and the table of the fleet of the organization */
export const getOrgFleetFilterChoices = cache(async () => {
  const [variantTags, manufacturers] = await Promise.all([
    getOrgFleetVariantTags(),
    getManufacturers(),
  ]);

  return toFleetFilterChoices(variantTags, manufacturers);
});
