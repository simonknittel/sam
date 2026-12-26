import {
  CreateItemType,
  useCreateItems,
  type CreateItem,
} from "@/modules/apps/hooks/useCreateItems";
import {
  CommandMenuPage,
  type CommandMenuAppEntry,
  type CommandMenuSubEntry,
} from "@/modules/apps/utils/types";
import { useCreateContext } from "@/modules/common/components/CreateContext";
import { useEndBrowserRuntimeSession } from "@/modules/remote-control-program/runtime/useBrowserRuntime";
import { SearchHitContent } from "@/modules/search/components/SearchHitContent";
import { useContentSearch } from "@/modules/search/hooks/useContentSearch";
import { useSearchRecording } from "@/modules/search/hooks/useSearchRecording";
import {
  OUTDATABLE_SEARCH_CONTENT_TYPES,
  SearchPlace,
} from "@sam-monorepo/domain";
import { Command } from "cmdk";
import { signOut } from "next-auth/react";
import { useRouter } from "next/navigation";
import type { ReactElement, Ref } from "react";
import { AiFillAppstore } from "react-icons/ai";
import { FaPlus } from "react-icons/fa";
import { RiLogoutCircleRLine } from "react-icons/ri";
import { useCmdKContext } from "./CmdKContext";
import { filterMenuItems } from "./filterMenuItems";
import { Item } from "./Item";
import { SearchHitGroups } from "./SearchHitGroups";
import { SpynetSearchPage } from "./SpynetSearchPage";

interface MenuItem {
  readonly id: string;
  readonly label: string;
  readonly keywords?: readonly string[];
  readonly icon: ReactElement;
  /** Only for a sub-entry: the name of its app */
  readonly appLabel?: string;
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

  const navigate = (href: string) => () => {
    router.push(href);
    close();
  };

  const openPage = (page: string) => () => {
    setPages((pages) => [...pages, page]);
    setSearch("");
  };

  return {
    close,
    navigate,
    openPage,
    openTarget: (target: CommandMenuSubEntry["target"]) =>
      "href" in target ? navigate(target.href) : openPage(target.page),
  };
};

interface ListProps {
  readonly ref: Ref<HTMLDivElement>;
}

export const List = ({ ref }: ListProps) => {
  const { search, searchType, pages, appEntries } = useCmdKContext();
  const { close } = useMenuActions();
  const createItems = useCreateItems();

  const page = pages.at(-1);
  const appPageEntry = page?.startsWith(APP_PAGE_PREFIX)
    ? appEntries.find((entry) => `${APP_PAGE_PREFIX}${entry.slug}` === page)
    : undefined;

  return (
    <Command.List ref={ref}>
      {!page && <RootPage />}

      {page === CREATE_PAGE && <CreatePage items={createItems} />}

      {appPageEntry && <AppPage entry={appPageEntry} />}

      {page === CommandMenuPage.SpynetSearch && (
        <SpynetSearchPage query={search} type={searchType} onSelect={close} />
      )}
    </Command.List>
  );
};

/** All apps, and with a search also the hits from their content */
const RootPage = () => {
  const { search, searchType, appEntries, endedQueryRef } = useCmdKContext();
  const { close, navigate, openPage, openTarget } = useMenuActions();
  const contentSearch = useContentSearch(search, searchType);
  const { recordOpenedHit, discardSearch } = useSearchRecording(
    SearchPlace.CommandMenu,
    contentSearch,
    endedQueryRef,
  );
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

  /** Without a search, a sub-entry is only on the page of its app */
  const subItems = appEntries.flatMap((entry) =>
    [...(entry.subEntries ?? []), ...entry.tabs].map(
      ({ label, keywords, target }): MenuItem => ({
        id: `${entry.slug}:${label}`,
        label,
        keywords,
        icon: entry.icon,
        appLabel: entry.label,
        onSelect: openTarget(target),
      }),
    ),
  );

  const getVisibleItems = () => {
    if (search.trim() === "") return sortedItems;
    // The user wants only the hits of one source
    if (searchType) return [];

    return filterMenuItems([...sortedItems, ...subItems], search);
  };
  const visibleItems = getVisibleItems();

  return (
    <>
      <Items items={visibleItems} onOpen={discardSearch} />

      <SearchHitGroups
        // A new filter also adds the same hits again (see CmdKDialog)
        key={contentSearch.types.join()}
        search={contentSearch}
        heading="Inhalte"
        renderHit={(hit) => <SearchHitContent hit={hit} />}
        onSelect={(hit) => {
          recordOpenedHit(hit);
          close();
        }}
        resultTypes={contentSearch.types}
        // The search continues on the results page, which records it
        onShowAllResults={() => {
          discardSearch();
          close();
        }}
        showsEmptyMessage={visibleItems.length === 0}
        hasOutdatedItems={
          !searchType || OUTDATABLE_SEARCH_CONTENT_TYPES.has(searchType)
        }
      />
    </>
  );
};

interface ItemsProps {
  readonly items: readonly MenuItem[];
  readonly onOpen?: () => void;
}

const Items = ({ items, onOpen }: ItemsProps) =>
  items.map(({ id, icon, label, appLabel, onSelect }) => (
    <Item
      key={id}
      id={id}
      icon={icon}
      label={label}
      appLabel={appLabel}
      onSelect={() => {
        onOpen?.();
        onSelect();
      }}
    />
  ));

interface CreatePageProps {
  readonly items: CreateItem[];
}

const CreatePage = ({ items }: CreatePageProps) => {
  const { search } = useCmdKContext();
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
      <Items
        items={filterMenuItems(items, search).map((item) => ({
          id: item.label,
          label: item.label,
          icon: <FaPlus />,
          onSelect: getOnSelect(item),
        }))}
      />
    </Command.Group>
  );
};

interface AppPageProps {
  readonly entry: CommandMenuAppEntry;
}

/** The sub-entries of an app, and the app itself */
const AppPage = ({ entry }: AppPageProps) => {
  const { search } = useCmdKContext();
  const { navigate, openTarget } = useMenuActions();

  const items: MenuItem[] = [
    {
      id: "open",
      label: `${entry.label} öffnen`,
      keywords: entry.keywords,
      icon: entry.icon,
      onSelect: navigate(entry.href),
    },
    ...(entry.subEntries?.map(({ label, keywords, target }) => ({
      id: label,
      label,
      keywords,
      icon: entry.icon,
      onSelect: openTarget(target),
    })) ?? []),
  ];

  return (
    <Command.Group
      heading={<div className="flex items-baseline gap-2">{entry.label}</div>}
    >
      <Items items={filterMenuItems(items, search)} />
    </Command.Group>
  );
};
