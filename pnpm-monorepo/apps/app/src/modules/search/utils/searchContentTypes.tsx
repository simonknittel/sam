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
  /** All items of the type after "Suche nach", for the placeholder */
  readonly dativeLabel: string;
  readonly icon: ReactElement;
}

export const SEARCH_CONTENT_TYPE_DISPLAYS: Readonly<
  Record<SearchContentType, SearchContentTypeDisplay>
> = {
  [SearchContentType.Citizen]: {
    label: "Citizen",
    pluralLabel: "Citizens",
    dativeLabel: "Citizens",
    icon: <FaUser />,
  },
  [SearchContentType.Organization]: {
    label: "Organisation",
    pluralLabel: "Organisationen",
    dativeLabel: "Organisationen",
    icon: <FaSitemap />,
  },
  [SearchContentType.Note]: {
    label: "Notiz",
    pluralLabel: "Notizen",
    dativeLabel: "Notizen",
    icon: <FaStickyNote />,
  },
  [SearchContentType.WikiPage]: {
    label: "Wiki",
    pluralLabel: "Wiki",
    dativeLabel: "Wiki-Seiten",
    icon: <FaBookOpen />,
  },
  [SearchContentType.BriefingPage]: {
    label: "Briefing",
    pluralLabel: "Briefings",
    dativeLabel: "Briefings",
    icon: <FaBookOpen />,
  },
  [SearchContentType.Event]: {
    label: "Event",
    pluralLabel: "Events",
    dativeLabel: "Events",
    icon: <MdEvent />,
  },
  [SearchContentType.EventTemplate]: {
    label: "Event-Vorlage",
    pluralLabel: "Event-Vorlagen",
    dativeLabel: "Event-Vorlagen",
    icon: <MdOutlineEventNote />,
  },
  [SearchContentType.Task]: {
    label: "Task",
    pluralLabel: "Tasks",
    dativeLabel: "Tasks",
    icon: <MdTaskAlt />,
  },
  [SearchContentType.Role]: {
    label: "Rolle",
    pluralLabel: "Rollen",
    dativeLabel: "Rollen",
    icon: <FaLock />,
  },
  [SearchContentType.ShipVariant]: {
    label: "Schiff",
    pluralLabel: "Schiffe",
    dativeLabel: "Schiffen",
    icon: <MdWorkspaces />,
  },
  [SearchContentType.CareerFlow]: {
    label: "Karriere",
    pluralLabel: "Karriere",
    dativeLabel: "Karrieren",
    icon: <TbMilitaryRank />,
  },
  [SearchContentType.GameMfdDashboard]: {
    label: "Game MFD",
    pluralLabel: "Game MFD",
    dativeLabel: "Game-MFD-Dashboards",
    icon: <FaGaugeHigh />,
  },
};
