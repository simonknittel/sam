import {
  choiceFilter,
  defineListFilters,
  multiChoiceFilter,
  sortFilter,
  textFilter,
} from "@/modules/common/utils/listFilters";
import {
  RecordStatus,
  statusFilter,
} from "@/modules/common/utils/statusFilter";
import { ShipAcquisitionSource } from "@sam-monorepo/database/browser";
import {
  ACQUISITION_SOURCE_LABEL,
  UNKNOWN_ACQUISITION_SOURCE_LABEL,
} from "./acquisitionSourceLabel";
import {
  AcquisitionSourceParameter,
  FleetSortParameter,
  FlightReadyParameter,
} from "./fleetSearchParameters";

const NAME_SORT_CHOICES = [
  { value: FleetSortParameter.NameAscending, label: "Name A - Z" },
  { value: FleetSortParameter.NameDescending, label: "Name Z - A" },
] as const;

/** The filters of both lists, before the sort */
const SHARED_FILTERS = {
  q: textFilter({ label: "Name" }),
  flight_ready: choiceFilter({
    label: "Flight ready",
    choices: [
      { value: FlightReadyParameter.All, label: "Alle" },
      { value: FlightReadyParameter.FlightReady, label: "Flight ready" },
    ],
    defaultValue: FlightReadyParameter.All,
  }),
  acquisition_source: choiceFilter({
    label: "Herkunft",
    choices: [
      { value: AcquisitionSourceParameter.All, label: "Alle" },
      {
        value: AcquisitionSourceParameter.Store,
        label: ACQUISITION_SOURCE_LABEL[ShipAcquisitionSource.STORE],
      },
      {
        value: AcquisitionSourceParameter.InGame,
        label: ACQUISITION_SOURCE_LABEL[ShipAcquisitionSource.IN_GAME],
      },
      {
        value: AcquisitionSourceParameter.Unknown,
        label: UNKNOWN_ACQUISITION_SOURCE_LABEL,
      },
    ],
    defaultValue: AcquisitionSourceParameter.All,
  }),
};

/** The choices of the tags and the manufacturers come with the page */
const TAG_AND_MANUFACTURER_FILTERS = {
  variantTags: multiChoiceFilter({ label: "Tags" }),
  manufacturerIds: multiChoiceFilter({ label: "Hersteller" }),
};

/** The ships of a citizen: my ships and the fleet of a citizen in the Spynet */
export const shipListFilters = defineListFilters(
  {
    ...SHARED_FILTERS,
    status: statusFilter([RecordStatus.Active, RecordStatus.Deleted]),
    ...TAG_AND_MANUFACTURER_FILTERS,
    sort: sortFilter({
      choices: NAME_SORT_CHOICES,
      defaultValue: FleetSortParameter.NameAscending,
    }),
  },
  { cursorPagination: true },
);

/** The fleet of the organization counts the ships of each variant */
export const orgFleetFilters = defineListFilters(
  {
    ...SHARED_FILTERS,
    ...TAG_AND_MANUFACTURER_FILTERS,
    sort: sortFilter({
      choices: [
        ...NAME_SORT_CHOICES,
        { value: FleetSortParameter.CountDescending, label: "Anzahl ↓" },
        { value: FleetSortParameter.CountAscending, label: "Anzahl ↑" },
      ],
      defaultValue: FleetSortParameter.CountDescending,
    }),
  },
  { cursorPagination: true },
);
