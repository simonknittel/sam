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
  /** All items of the type, for the filter */
  readonly pluralLabel: string;
  readonly icon: ReactElement;
}

export const SEARCH_CONTENT_TYPE_DISPLAYS: Readonly<
  Record<SearchContentType, SearchContentTypeDisplay>
> = {
  [SearchContentType.Citizen]: {
    label: "Citizen",
    pluralLabel: "Citizens",
    icon: <FaUser />,
  },
  [SearchContentType.Organization]: {
    label: "Organisation",
    pluralLabel: "Organisationen",
    icon: <FaSitemap />,
  },
  [SearchContentType.Note]: {
    label: "Notiz",
    pluralLabel: "Notizen",
    icon: <FaStickyNote />,
  },
  [SearchContentType.WikiPage]: {
    label: "Wiki",
    pluralLabel: "Wiki",
    icon: <FaBookOpen />,
  },
  [SearchContentType.BriefingPage]: {
    label: "Briefing",
    pluralLabel: "Briefings",
    icon: <FaBookOpen />,
  },
  [SearchContentType.Event]: {
    label: "Event",
    pluralLabel: "Events",
    icon: <MdEvent />,
  },
  [SearchContentType.EventTemplate]: {
    label: "Event-Vorlage",
    pluralLabel: "Event-Vorlagen",
    icon: <MdOutlineEventNote />,
  },
  [SearchContentType.Task]: {
    label: "Task",
    pluralLabel: "Tasks",
    icon: <MdTaskAlt />,
  },
  [SearchContentType.Role]: {
    label: "Rolle",
    pluralLabel: "Rollen",
    icon: <FaLock />,
  },
  [SearchContentType.ShipVariant]: {
    label: "Schiff",
    pluralLabel: "Schiffe",
    icon: <MdWorkspaces />,
  },
  [SearchContentType.CareerFlow]: {
    label: "Karriere",
    pluralLabel: "Karriere",
    icon: <TbMilitaryRank />,
  },
  [SearchContentType.GameMfdDashboard]: {
    label: "Game MFD",
    pluralLabel: "Game MFD",
    icon: <FaGaugeHigh />,
  },
};
