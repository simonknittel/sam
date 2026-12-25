import { SearchContentType } from "@sam-monorepo/domain";
import type { ReactElement } from "react";
import {
  FaBookOpen,
  FaLock,
  FaSitemap,
  FaStickyNote,
  FaUser,
} from "react-icons/fa";
import { FaGaugeHigh } from "react-icons/fa6";
import {
  MdEvent,
  MdOutlineEventNote,
  MdTaskAlt,
  MdWorkspaces,
} from "react-icons/md";
import { TbMilitaryRank } from "react-icons/tb";

interface SearchContentTypeDisplay {
  /** Tells where a hit comes from */
  readonly label: string;
  readonly icon: ReactElement;
}

export const SEARCH_CONTENT_TYPE_DISPLAYS: Readonly<
  Record<SearchContentType, SearchContentTypeDisplay>
> = {
  [SearchContentType.Citizen]: { label: "Citizen", icon: <FaUser /> },
  [SearchContentType.Organization]: {
    label: "Organisation",
    icon: <FaSitemap />,
  },
  [SearchContentType.Note]: { label: "Notiz", icon: <FaStickyNote /> },
  [SearchContentType.WikiPage]: { label: "Wiki", icon: <FaBookOpen /> },
  [SearchContentType.BriefingPage]: { label: "Briefing", icon: <FaBookOpen /> },
  [SearchContentType.Event]: { label: "Event", icon: <MdEvent /> },
  [SearchContentType.EventTemplate]: {
    label: "Event-Vorlage",
    icon: <MdOutlineEventNote />,
  },
  [SearchContentType.Task]: { label: "Task", icon: <MdTaskAlt /> },
  [SearchContentType.Role]: { label: "Rolle", icon: <FaLock /> },
  [SearchContentType.ShipVariant]: {
    label: "Schiff",
    icon: <MdWorkspaces />,
  },
  [SearchContentType.CareerFlow]: {
    label: "Karriere",
    icon: <TbMilitaryRank />,
  },
  [SearchContentType.GameMfdDashboard]: {
    label: "Game MFD",
    icon: <FaGaugeHigh />,
  },
};
