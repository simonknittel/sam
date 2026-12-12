import {
  CommandMenuPage,
  type CommandMenuAppEntry,
} from "@/modules/apps/utils/types";
import { useCreateContext } from "@/modules/common/components/CreateContext";
import { useEndBrowserRuntimeSession } from "@/modules/remote-control-program/runtime/useBrowserRuntime";
import { Command } from "cmdk";
import { signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import type { ReactElement } from "react";
import { AiFillAppstore } from "react-icons/ai";
import { FaPlus } from "react-icons/fa";
import { RiLogoutCircleRLine } from "react-icons/ri";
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
  keywords?: readonly string[];
  icon?: ReactElement;
  type: MenuItemType;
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

/** The pages of the menu that list the sub-entries of an app */
const APP_PAGE_PREFIX = "app:";
const CREATE_PAGE = "create";

const toMenuItem = (entry: CommandMenuAppEntry): MenuItem =>
  entry.subEntries
    ? {
        id: entry.slug,
        label: entry.label,
        keywords: entry.keywords,
        icon: entry.icon,
        type: MenuItemType.Page,
        page: `${APP_PAGE_PREFIX}${entry.slug}`,
      }
    : {
        id: entry.slug,
        label: entry.label,
        keywords: entry.keywords,
        icon: entry.icon,
        type: MenuItemType.Link,
        href: entry.href,
      };

export const List = () => {
  const { setOpen, search, setSearch, pages, setPages, appEntries } =
    useCmdKContext();
  const createItems = useCreateItems();
  const endBrowserRuntimeSession = useEndBrowserRuntimeSession();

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
      id: "apps",
      label: "Apps",
      icon: <AiFillAppstore />,
      type: MenuItemType.Link,
      href: "/app/apps",
    },
    ...(createItems.length > 0
      ? [
          {
            id: "create",
            label: "Neu erstellen",
            keywords: ["Neu", "Erstellen", "Anlegen", "Create", "New"],
            icon: <FaPlus />,
            type: MenuItemType.Page,
            page: CREATE_PAGE,
          } satisfies PageMenuItem,
        ]
      : []),
    ...appEntries.map(toMenuItem),
  ];

  const sortedItems = menuItems.toSorted((first, second) =>
    first.label.localeCompare(second.label, "de"),
  );

  const page = pages.at(-1);
  const appPageEntry = page?.startsWith(APP_PAGE_PREFIX)
    ? appEntries.find((entry) => `${APP_PAGE_PREFIX}${entry.slug}` === page)
    : undefined;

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
      {!page && <>{sortedItems.map(renderMenuItem)}</>}

      {page === CREATE_PAGE && <CreatePage items={createItems} />}

      {appPageEntry && <AppPage entry={appPageEntry} />}

      {page === CommandMenuPage.SpynetSearch && (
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
        openCreateModal(item.formId);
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

interface AppPageProps {
  readonly entry: CommandMenuAppEntry;
}

const AppPage = ({ entry }: AppPageProps) => {
  const { setOpen, setSearch, setPages } = useCmdKContext();

  return (
    <Command.Group
      heading={<div className="flex items-baseline gap-2">{entry.label}</div>}
    >
      {entry.subEntries?.map((subEntry) => {
        const { target } = subEntry;

        return "href" in target ? (
          <LinkItem
            key={subEntry.label}
            label={subEntry.label}
            keywords={subEntry.keywords}
            icon={entry.icon}
            href={target.href}
            setOpen={setOpen}
            setSearch={setSearch}
          />
        ) : (
          <PageItem
            key={subEntry.label}
            label={subEntry.label}
            keywords={subEntry.keywords}
            icon={entry.icon}
            setPages={() => setPages((pages) => [...pages, target.page])}
            setSearch={setSearch}
          />
        );
      })}
    </Command.Group>
  );
};
