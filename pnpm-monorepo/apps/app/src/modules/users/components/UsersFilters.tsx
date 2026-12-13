import { RadioFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/RadioFilter";
import { SingleSelectComboboxFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/SingleSelectComboboxFilter";
import { TextSearchFilter } from "@/modules/common/components/layouts/SidebarLayout/Filters/TextSearchFilter";
import { userListFilters } from "../utils/userListFilters";

interface Props {
  /** The search ignores the TeamSpeak IDs without `teamspeak-id;read` */
  readonly canSearchTeamspeakId: boolean;
}

export const UsersFilters = ({ canSearchTeamspeakId }: Props) => {
  const { fields } = userListFilters;

  return (
    <>
      <TextSearchFilter
        filter={
          canSearchTeamspeakId
            ? fields.q
            : { ...fields.q, label: "Handle oder Discord ID" }
        }
      />

      <SingleSelectComboboxFilter filter={fields.sort} />

      <RadioFilter filter={fields.banned} />

      <RadioFilter filter={fields.two_factor} />
    </>
  );
};
