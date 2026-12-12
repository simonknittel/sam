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
import { Item } from "./Item";
import { SpynetSearchPage } from "./SpynetSearchPage";

interface MenuItem {
  readonly id: string;
  readonly label: string;
  readonly keywords?: readonly string[];
  readonly icon: ReactElement;
  readonly onSelect: () => void;
}

/** The pages of the menu that list the sub-entries of an app */
const APP_PAGE_PREFIX = "app:";
const CREATE_PAGE = "create";

/** A link closes the menu, a page of the menu opens in it */
const useMenuActions = () => {
  const { setOpen, setSearch, setPages } = useCmdKContext();
  const router = useRouter();

  const close = () => {
    setOpen(false);
    setSearch("");
    setPages([]);
  };

  return {
    close,
    navigate: (href: string) => () => {
      router.push(href);
      close();
    },
    openPage: (page: string) => () => {
      setPages((pages) => [...pages, page]);
      setSearch("");
    },
  };
};

export const List = () => {
  const { search, pages, appEntries } = useCmdKContext();
  const { close, navigate, openPage } = useMenuActions();
  const createItems = useCreateItems();
  const endBrowserRuntimeSession = useEndBrowserRuntimeSession();

  const menuItems: MenuItem[] = [
    {
      id: "logout",
      label: "Abmelden",
      keywords: ["Log out"],
      icon: <RiLogoutCircleRLine />,
      onSelect: () => {
        endBrowserRuntimeSession();
        void signOut({ callbackUrl: "/" });
      },
    },
    {
      id: "apps",
      label: "Apps",
      icon: <AiFillAppstore />,
      onSelect: navigate("/app/apps"),
    },
    ...(createItems.length > 0
      ? [
          {
            id: "create",
            label: "Neu erstellen",
            keywords: ["Neu", "Erstellen", "Anlegen", "Create", "New"],
            icon: <FaPlus />,
            onSelect: openPage(CREATE_PAGE),
          },
        ]
      : []),
    ...appEntries.map((entry): MenuItem => ({
      id: entry.slug,
      label: entry.label,
      keywords: entry.keywords,
      icon: entry.icon,
      onSelect: entry.subEntries
        ? openPage(`${APP_PAGE_PREFIX}${entry.slug}`)
        : navigate(entry.href),
    })),
  ];

  const sortedItems = menuItems.toSorted((first, second) =>
    first.label.localeCompare(second.label, "de"),
  );

  const page = pages.at(-1);
  const appPageEntry = page?.startsWith(APP_PAGE_PREFIX)
    ? appEntries.find((entry) => `${APP_PAGE_PREFIX}${entry.slug}` === page)
    : undefined;

  return (
    <Command.List>
      {!page &&
        sortedItems.map(({ id, ...item }) => <Item key={id} {...item} />)}

      {page === CREATE_PAGE && <CreatePage items={createItems} />}

      {appPageEntry && <AppPage entry={appPageEntry} />}

      {page === CommandMenuPage.SpynetSearch && (
        <SpynetSearchPage search={search} onSelect={close} />
      )}
    </Command.List>
  );
};

interface CreatePageProps {
  readonly items: CreateItem[];
}

const CreatePage = ({ items }: CreatePageProps) => {
  const { close, navigate } = useMenuActions();
  const { openCreateModal } = useCreateContext();

  const getOnSelect = (item: CreateItem) => {
    switch (item.type) {
      case CreateItemType.Link:
        return navigate(item.href);

      case CreateItemType.Modal:
        return () => {
          close();
          openCreateModal(item.formId);
        };

      default:
        throw new Error(`Unknown item.type: ${item satisfies never}`);
    }
  };

  return (
    <Command.Group
      heading={<div className="flex items-baseline gap-2">Neu erstellen</div>}
    >
      {items.map((item) => (
        <Item
          key={item.label}
          label={item.label}
          icon={<FaPlus />}
          onSelect={getOnSelect(item)}
        />
      ))}
    </Command.Group>
  );
};

interface AppPageProps {
  readonly entry: CommandMenuAppEntry;
}

/** The sub-entries of an app, and the app itself */
const AppPage = ({ entry }: AppPageProps) => {
  const { navigate, openPage } = useMenuActions();

  return (
    <Command.Group
      heading={<div className="flex items-baseline gap-2">{entry.label}</div>}
    >
      <Item
        label={`${entry.label} öffnen`}
        keywords={entry.keywords}
        icon={entry.icon}
        onSelect={navigate(entry.href)}
      />

      {entry.subEntries?.map(({ label, keywords, target }) => (
        <Item
          key={label}
          label={label}
          keywords={keywords}
          icon={entry.icon}
          onSelect={
            "href" in target ? navigate(target.href) : openPage(target.page)
          }
        />
      ))}
    </Command.Group>
  );
};
