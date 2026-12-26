import { FaSearch } from "react-icons/fa";

interface Props {
  readonly children?: string;
}

/** The text of the link to the results page, at the end of each list of hits */
export const AllResultsLabel = ({
  children = "Alle Ergebnisse anzeigen",
}: Props) => (
  <>
    <FaSearch className="flex-none text-sm text-neutral-500" />
    {children}
  </>
);
