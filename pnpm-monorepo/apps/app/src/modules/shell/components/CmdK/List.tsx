import { externalApps } from "@/modules/apps/utils/externalApps";
import { useAuthentication } from "@/modules/auth/hooks/useAuthentication";
import { useCreateContext } from "@/modules/common/components/CreateContext";
import { cornerstoneImageBrowserItemTypes } from "@/modules/cornerstone-image-browser/utils/config";
import {
  useEndBrowserRuntimeSession,
  useIsRemoteControlProgramAvailable,
} from "@/modules/remote-control-program/runtime/useBrowserRuntime";
import { Command } from "cmdk";
import type { Session } from "next-auth";
import { signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import type { ReactElement } from "react";
import { AiFillAppstore } from "react-icons/ai";
import {
  FaBookOpen,
  FaBullhorn,
  FaCalendarAlt,
  FaCamera,
  FaChartLine,
  FaClock,
  FaHome,
  FaLock,
  FaPiggyBank,
  FaPlus,
  FaRobot,
  FaTools,
  FaUser,
} from "react-icons/fa";
import {
  FaCodePullRequest,
  FaFileArrowUp,
  FaScaleBalanced,
  FaTableList,
  FaWallet,
} from "react-icons/fa6";
import { IoDocuments } from "react-icons/io5";
import { MdEvent, MdTaskAlt, MdWorkspaces } from "react-icons/md";
import { RiLogoutCircleRLine, RiSpyFill } from "react-icons/ri";
import { TbMilitaryRank } from "react-icons/tb";
import {
  CreateItemType,
  useCreateItems,
  type CreateItem,
} from "../../hooks/useCreateItems";
import { useCmdKContext } from "./CmdKContext";
import { CommandItem, LinkItem, PageItem } from "./Item";
import { SpynetSearchPage } from "./SpynetSearchPage";

enum MenuItemType {
  Link = "link",
  Page = "page",
  Command = "command",
}

interface BaseMenuItem {
  id: string;
  label: string;
  keywords?: string[];
  icon?: ReactElement;
  type: MenuItemType;
  authKey?: string;
}

interface LinkMenuItem extends BaseMenuItem {
  type: MenuItemType.Link;
  href: string;
}

interface PageMenuItem extends BaseMenuItem {
  type: MenuItemType.Page;
  page: string;
}

interface CommandMenuItem extends BaseMenuItem {
  type: MenuItemType.Command;
  onSelect: () => void | Promise<void>;
}

type MenuItem = LinkMenuItem | PageMenuItem | CommandMenuItem;

export const List = () => {
  const authentication = useAuthentication();
  if (!authentication || !authentication.session.entity)
    throw new Error("Forbidden");

  const { setOpen, search, setSearch, pages, setPages, canReadCareer } =
    useCmdKContext();
  const createItems = useCreateItems();
  const canUseRemoteControlProgram = useIsRemoteControlProgramAvailable();
  const endBrowserRuntimeSession = useEndBrowserRuntimeSession();

  const [
    citizenRead,
    organizationRead,
    orgFleetRead,
    shipManage,
    userRead,
    roleManage,
    taskRead,
    silcRead,
    profitDistributionCycleRead,
    penaltyEntryCreate,
    logAnalyzerRead,
    eventRead,
    globalStatisticsRead,
    systemLogRead,
    manualNotificationManage,
    mcpUse,
  ] = [
    authentication.authorize("citizen", "read"),
    authentication.authorize("organization", "read"),
    authentication.authorize("orgFleet", "read"),
    authentication.authorize("ship", "manage"),
    authentication.authorize("user", "read"),
    authentication.authorize("role", "manage"),
    authentication.authorize("task", "read"),
    authentication.authorize("silcBalanceOfOtherCitizen", "read"),
    authentication.authorize("profitDistributionCycle", "read"),
    authentication.authorize("penaltyEntry", "create"),
    authentication.authorize("logAnalyzer", "read"),
    authentication.authorize("event", "read"),
    authentication.authorize("globalStatistics", "read"),
    authentication.authorize("systemLog", "read"),
    authentication.authorize("manualNotification", "manage"),
    authentication.authorize("mcp", "use"),
  ];
  const careerRead = canReadCareer ?? false;
  const fleetRead = orgFleetRead || shipManage;
  const iamRead = userRead || roleManage;
  const spynetRead = citizenRead || organizationRead;

  const authMap: Record<string, boolean | Session> = {
    eventRead,
    fleetRead,
    profitDistributionCycleRead,
    iamRead,
    careerRead,
    auecWallet: canUseRemoteControlProgram,
    /** The Log Analyzer also needs the Remote Control Program (its decision 24) */
    logAnalyzerRead: logAnalyzerRead && canUseRemoteControlProgram,
    silcRead,
    spynetRead,
    globalStatisticsRead,
    penaltyEntryCreate,
    taskRead,
    systemLogRead,
    manualNotificationManage,
    mcpUse,
    create: createItems.length > 0,
  };

  const menuItems: MenuItem[] = [
    {
      id: "logout",
      label: "Abmelden",
      keywords: ["Log out"],
      icon: <RiLogoutCircleRLine />,
      type: MenuItemType.Command,
      onSelect: async () => {
        endBrowserRuntimeSession();
        await signOut({ callbackUrl: "/" });
      },
    },
    {
      id: "account",
      label: "Account",
      icon: <FaUser />,
      type: MenuItemType.Link,
      href: "/app/account",
    },
    {
      id: "apps",
      label: "Apps",
      icon: <AiFillAppstore />,
      type: MenuItemType.Link,
      href: "/app/apps",
    },
    {
      id: "auec-wallet",
      label: "aUEC Wallet",
      keywords: ["Kontostand", "Geld", "Einnahmen", "Ausgaben"],
      icon: <FaWallet />,
      type: MenuItemType.Link,
      href: "/app/auec-wallet",
      authKey: "auecWallet",
    },
    {
      id: "avatar-creator",
      label: "Avatar Creator",
      icon: <FaCamera />,
      type: MenuItemType.Link,
      href: "/app/avatar-creator",
    },
    {
      id: "changelog",
      label: "Changelog",
      keywords: ["Changelog", "Updates"],
      icon: <FaCodePullRequest />,
      type: MenuItemType.Link,
      href: "/app/changelog",
    },
    {
      id: "cornerstone-image-browser",
      label: "Cornerstone Image Browser",
      icon: <FaTools />,
      type: MenuItemType.Page,
      page: "cornerstone-image-browser",
    },
    {
      id: "create",
      label: "Neu erstellen",
      keywords: ["Neu", "Erstellen", "Anlegen", "Create", "New"],
      icon: <FaPlus />,
      type: MenuItemType.Page,
      page: "create",
      authKey: "create",
    },
    {
      id: "dashboard",
      label: "Dashboard",
      keywords: ["Dashboard", "Startseite", "Homepage"],
      icon: <FaHome />,
      type: MenuItemType.Link,
      href: "/app",
    },
    {
      id: "dogfight-trainer",
      label: "Dogfight Trainer",
      keywords: ["Dogfight Trainer", "Asteroids"],
      icon: <FaTools />,
      type: MenuItemType.Link,
      href: "/app/dogfight-trainer",
    },
    {
      id: "documents",
      label: "Dokumente",
      keywords: ["Dokumente", "Documents", "Dateien"],
      icon: <IoDocuments />,
      type: MenuItemType.Link,
      href: "/app/documents",
    },
    {
      id: "events",
      label: "Events",
      keywords: ["Events", "Veranstaltungen"],
      icon: <MdEvent />,
      type: MenuItemType.Link,
      href: "/app/events",
      authKey: "eventRead",
    },
    {
      id: "fleet",
      label: "Flotte",
      keywords: ["Flotte", "Fleet", "Schiffe", "Ships", "Overview"],
      icon: <MdWorkspaces />,
      type: MenuItemType.Link,
      href: "/app/fleet",
      authKey: "fleetRead",
    },
    {
      id: "sincome",
      label: "SINcome",
      icon: <FaPiggyBank />,
      type: MenuItemType.Link,
      href: "/app/sincome",
      authKey: "profitDistributionCycleRead",
    },
    {
      id: "wiki",
      label: "Wiki",
      keywords: ["Wiki", "Hilfe", "Help", "Support", "Wissen"],
      icon: <FaBookOpen />,
      type: MenuItemType.Link,
      href: "/app/wiki",
    },
    {
      id: "iam",
      label: "IAM",
      icon: <FaLock />,
      type: MenuItemType.Page,
      page: "iam",
      authKey: "iamRead",
    },
    {
      id: "calendar",
      label: "Kalender",
      keywords: ["Kalender", "Calendar", "Termine", "Geburtstage"],
      icon: <FaCalendarAlt />,
      type: MenuItemType.Link,
      href: "/app/calendar",
    },
    {
      id: "career",
      label: "Karriere",
      keywords: ["Karriere", "Career", "Laufbahn"],
      icon: <TbMilitaryRank />,
      type: MenuItemType.Link,
      href: "/app/career",
      authKey: "careerRead",
    },
    {
      id: "manual-notifications",
      label: "Benachrichtigungen",
      keywords: ["Benachrichtigungen", "Notifications"],
      icon: <FaBullhorn />,
      type: MenuItemType.Link,
      href: "/app/manual-notifications",
      authKey: "manualNotificationManage",
    },
    {
      id: "ai-agents",
      label: "KI-Agenten",
      keywords: [
        "MCP",
        "KI",
        "AI",
        "Agenten",
        "Plugin",
        "Skills",
        "Claude",
        "ChatGPT",
        "Codex",
      ],
      icon: <FaRobot />,
      type: MenuItemType.Link,
      href: "/app/ai-agents",
      authKey: "mcpUse",
    },
    {
      id: "log-analyzer",
      label: "Log Analyzer",
      icon: <FaTools />,
      type: MenuItemType.Link,
      href: "/app/tools/log-analyzer",
      authKey: "logAnalyzerRead",
    },
    {
      id: "silc",
      label: "SILC",
      icon: <FaPiggyBank />,
      type: MenuItemType.Link,
      href: "/app/silc",
      authKey: "silcRead",
    },
    {
      id: "spynet",
      label: "Spynet",
      icon: <RiSpyFill />,
      type: MenuItemType.Page,
      page: "spynet",
      authKey: "spynetRead",
    },
    {
      id: "statistics",
      label: "Statistiken",
      keywords: ["Charts", "Analytics"],
      icon: <FaChartLine />,
      type: MenuItemType.Link,
      href: "/app/statistics",
      authKey: "globalStatisticsRead",
    },
    {
      id: "penalty-points",
      label: "Strafpunkte",
      keywords: ["Strafpunkte", "Penalty Points"],
      icon: <FaScaleBalanced />,
      type: MenuItemType.Link,
      href: "/app/penalty-points",
      authKey: "penaltyEntryCreate",
    },
    {
      id: "system-log",
      label: "System Log",
      icon: <FaTableList />,
      type: MenuItemType.Link,
      href: "/app/system-log",
      authKey: "systemLogRead",
    },
    {
      id: "tasks",
      label: "Tasks",
      keywords: ["Tasks", "Aufgaben", "Quests"],
      icon: <MdTaskAlt />,
      type: MenuItemType.Link,
      href: "/app/tasks",
      authKey: "taskRead",
    },
    {
      id: "timezones",
      label: "Timezones",
      keywords: ["Timezones", "Zeitzonen"],
      icon: <FaClock />,
      type: MenuItemType.Link,
      href: "/app/timezones",
    },
    {
      id: "uploads",
      label: "Uploads",
      keywords: ["Uploads", "Dateien", "Bilder", "Anhänge"],
      icon: <FaFileArrowUp />,
      type: MenuItemType.Link,
      href: "/app/uploads",
    },

    ...externalApps.map((app): LinkMenuItem => ({
      id: `external-${app.slug}`,
      label: app.name,
      icon: app.icon,
      type: MenuItemType.Link,
      href: `/app/external/${app.slug}`,
    })),
  ];

  const filteredAndSortedItems = menuItems
    .filter((item) => {
      if (!item.authKey) return true;
      return Boolean(authMap[item.authKey]);
    })
    .sort((a, b) => a.label.localeCompare(b.label, "de"));

  const page = pages.at(-1);

  const renderMenuItem = (item: MenuItem) => {
    switch (item.type) {
      case MenuItemType.Link:
        return (
          <LinkItem
            key={item.id}
            label={item.label}
            keywords={item.keywords}
            icon={item.icon}
            href={item.href}
            setOpen={setOpen}
            setSearch={setSearch}
          />
        );
      case MenuItemType.Page:
        return (
          <PageItem
            key={item.id}
            label={item.label}
            keywords={item.keywords}
            icon={item.icon}
            setPages={() => setPages((pages) => [...pages, item.page])}
            setSearch={setSearch}
          />
        );
      case MenuItemType.Command:
        return (
          <CommandItem
            key={item.id}
            label={item.label}
            keywords={item.keywords}
            icon={item.icon}
            onSelect={item.onSelect}
          />
        );
      default:
        throw new Error(`Unknown item.type: ${item satisfies never}`);
    }
  };

  return (
    <Command.List>
      {!page && <>{filteredAndSortedItems.map(renderMenuItem)}</>}

      {page === "cornerstone-image-browser" && <CornerstoneImageBrowserPage />}

      {page === "create" && <CreatePage items={createItems} />}

      {page === "iam" && (
        <IAMPage userRead={userRead} roleManage={roleManage} />
      )}

      {page === "spynet" && <SpynetPage />}

      {page === "spynet-search" && (
        <SpynetSearchPage
          search={search}
          onSelect={() => {
            setOpen(false);
            setSearch("");
            setPages([]);
          }}
        />
      )}
    </Command.List>
  );
};

const CornerstoneImageBrowserPage = () => {
  const { setOpen, setSearch } = useCmdKContext();

  return (
    <Command.Group
      heading={
        <div className="flex items-baseline gap-2">
          Cornerstone Image Browser
        </div>
      }
    >
      {cornerstoneImageBrowserItemTypes.map((item) => (
        <LinkItem
          key={item.page}
          label={item.title}
          hideIconPlaceholder
          href={`/app/tools/cornerstone-image-browser/${item.page}`}
          setOpen={setOpen}
          setSearch={setSearch}
        />
      ))}
    </Command.Group>
  );
};

interface CreatePageProps {
  readonly items: CreateItem[];
}

const CreatePage = ({ items }: CreatePageProps) => {
  const { setOpen, setSearch, setPages } = useCmdKContext();
  const { openCreateModal } = useCreateContext();
  const router = useRouter();

  const handleSelect = (item: CreateItem) => {
    setOpen(false);
    setSearch("");
    setPages([]);

    switch (item.type) {
      case CreateItemType.Link:
        router.push(item.href);
        break;

      case CreateItemType.Modal:
        openCreateModal(item.modalId);
        break;

      default:
        throw new Error(`Unknown item.type: ${item satisfies never}`);
    }
  };

  return (
    <Command.Group
      heading={<div className="flex items-baseline gap-2">Neu erstellen</div>}
    >
      {items.map((item) => (
        <CommandItem
          key={item.label}
          label={item.label}
          icon={<FaPlus />}
          onSelect={() => handleSelect(item)}
        />
      ))}
    </Command.Group>
  );
};

interface IAMPageProps {
  readonly userRead: boolean | Session;
  readonly roleManage: boolean | Session;
}

const IAMPage = ({ userRead, roleManage }: IAMPageProps) => {
  const { setOpen, setSearch } = useCmdKContext();

  return (
    <Command.Group
      heading={<div className="flex items-baseline gap-2">IAM</div>}
    >
      {userRead && (
        <LinkItem
          label="Benutzer"
          keywords={["Users"]}
          icon={<FaLock />}
          href="/app/iam/users"
          setOpen={setOpen}
          setSearch={setSearch}
        />
      )}

      {roleManage && (
        <>
          <LinkItem
            label="Berechtigungsmatrix"
            keywords={["Berechtigungen", "Permissions"]}
            icon={<FaLock />}
            href="/app/iam/permission-matrix"
            setOpen={setOpen}
            setSearch={setSearch}
          />

          <LinkItem
            label="Vererbungsmatrix"
            keywords={["Vererbungen", "Inheritance"]}
            icon={<FaLock />}
            href="/app/iam/inheritance-matrix"
            setOpen={setOpen}
            setSearch={setSearch}
          />

          <LinkItem
            label="Rollen"
            keywords={["Berechtigungen", "Permissions"]}
            icon={<FaLock />}
            href="/app/iam/roles"
            setOpen={setOpen}
            setSearch={setSearch}
          />

          <LinkItem
            label="Tags"
            keywords={["Rollen-Tags", "Role tags"]}
            icon={<FaLock />}
            href="/app/iam/tags"
            setOpen={setOpen}
            setSearch={setSearch}
          />
        </>
      )}
    </Command.Group>
  );
};

const SpynetPage = () => {
  const { setOpen, setSearch, setPages } = useCmdKContext();

  const authentication = useAuthentication();

  return (
    <Command.Group
      heading={<div className="flex items-baseline gap-2">Spynet</div>}
    >
      {authentication && authentication.session.entity && (
        <LinkItem
          label="Mein Profil"
          icon={<RiSpyFill />}
          section="Spynet"
          href={`/app/spynet/citizen/${authentication.session.entity.id}`}
          setOpen={setOpen}
          setSearch={setSearch}
        />
      )}

      <PageItem
        label="Profil suchen"
        icon={<RiSpyFill />}
        section="Spynet"
        setPages={() => setPages((pages) => [...pages, "spynet-search"])}
        setSearch={setSearch}
      />
    </Command.Group>
  );
};
