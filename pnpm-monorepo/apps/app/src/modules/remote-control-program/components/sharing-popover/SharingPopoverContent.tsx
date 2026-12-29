"use client";

import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";
import Tab from "@/modules/common/components/tabs/Tab";
import TabPanel from "@/modules/common/components/tabs/TabPanel";
import {
  TabsProvider,
  useTabsContext,
} from "@/modules/common/components/tabs/TabsContext";
import { useRef, useState, type ComponentProps, type RefObject } from "react";
import { flushSync } from "react-dom";
import { LogFolderState } from "../../runtime/types";
import { useBrowserRuntime } from "../../runtime/useBrowserRuntime";
import { QueryErrorNote } from "../QueryErrorNote";
import { ActionLogSection } from "./ActionLogSection";
import { RuntimesSection } from "./RuntimesSection";
import { SharedWithOthersSection } from "./SharedWithOthersSection";
import {
  DESKTOP_COMPANION_LOCATION,
  SHARING_POPOVER_TAB_LABELS,
  SharingPopoverRuntimeTab,
  SharingPopoverTab,
  type SharingPopoverLocation,
  type SharingPopoverRuntimeLocation,
} from "./SharingPopoverTab";
import { SharingPopoverTabList } from "./SharingPopoverTabList";
import { StartSection } from "./StartSection";
import {
  useDesktopCompanionSignInsQuery,
  useSharingPopoverQuery,
} from "./useSharingPopoverQuery";
import { SHARING_POPOVER_TITLE } from "./useSharingPopoverTrigger";

interface Props {
  /** For example the Log Analyzer asks for the log folder. Null: the trigger opened the popover. */
  readonly locationOfControlUi: SharingPopoverLocation | null;
}

/**
 * The content of the sharing popover in the top bar and in the bottom sheet.
 * The sub-tab of this browser does not wait for the data of the server.
 */
export const SharingPopoverContent = ({ locationOfControlUi }: Props) => {
  const query = useSharingPopoverQuery();
  const { data } = query;
  const signInsQuery = useDesktopCompanionSignInsQuery();
  const folderState = useBrowserRuntime()?.state.folder.state;
  const tabListRef = useRef<HTMLDivElement>(null);
  const runtimeTabListRef = useRef<HTMLDivElement>(null);

  // The content mounts at each open of the popover
  const [initialLocation] = useState((): SharingPopoverLocation => {
    if (locationOfControlUi) return locationOfControlUi;
    return folderState === LogFolderState.NotSelected ||
      folderState === LogFolderState.NotSupported
      ? { tab: SharingPopoverTab.Start }
      : DESKTOP_COMPANION_LOCATION;
  });
  const [runtimeTab, setRuntimeTab] = useState(
    initialLocation.tab === SharingPopoverTab.Runtimes
      ? initialLocation.runtimeTab
      : SharingPopoverRuntimeTab.DesktopCompanion,
  );

  return (
    <TabsProvider initialActiveTab={initialLocation.tab}>
      <h2 className="mb-3 font-mono text-lg font-bold uppercase">
        {SHARING_POPOVER_TITLE}
      </h2>

      <SharingPopoverTabList ref={tabListRef}>
        {/* On a phone, all tabs must fit into one row */}
        <div className="flex">
          <Tab id={SharingPopoverTab.Start}>
            {SHARING_POPOVER_TAB_LABELS[SharingPopoverTab.Start]}
          </Tab>
          <Tab id={SharingPopoverTab.Grants}>
            {SHARING_POPOVER_TAB_LABELS[SharingPopoverTab.Grants]}
            {data && data.grants.length > 0 && (
              <span className="max-sm:hidden">({data.grants.length})</span>
            )}
          </Tab>
          <Tab id={SharingPopoverTab.Runtimes}>
            {SHARING_POPOVER_TAB_LABELS[SharingPopoverTab.Runtimes]}
          </Tab>
          <Tab id={SharingPopoverTab.ActionLog}>
            {SHARING_POPOVER_TAB_LABELS[SharingPopoverTab.ActionLog]}
          </Tab>
        </div>
      </SharingPopoverTabList>

      <TabPanel id={SharingPopoverTab.Start}>
        <StartPanel
          tabListRef={tabListRef}
          runtimeTabListRef={runtimeTabListRef}
          onShowRuntimeLocation={(location) =>
            setRuntimeTab(location.runtimeTab)
          }
        />
      </TabPanel>

      <TabPanel id={SharingPopoverTab.Grants}>
        <ServerState
          isPending={query.isPending}
          error={query.error}
          onRetry={() => void query.refetch()}
        />

        {data && (
          <SharedWithOthersSection
            grants={data.grants}
            maximumActiveGrantCount={data.maximumActiveGrantCount}
            canChooseCitizen={data.canChooseCitizen}
            canChooseRole={data.canChooseRole}
            canChooseEvent={data.canChooseEvent}
          />
        )}
      </TabPanel>

      <TabPanel id={SharingPopoverTab.Runtimes}>
        <RuntimesSection
          runtimeTab={runtimeTab}
          onRuntimeTabChange={setRuntimeTab}
          tabListRef={runtimeTabListRef}
          serverState={
            <ServerState
              isPending={query.isPending || signInsQuery.isPending}
              error={query.error ?? signInsQuery.error}
              onRetry={() => {
                void query.refetch();
                void signInsQuery.refetch();
              }}
            />
          }
          desktopCompanionSignIns={signInsQuery.data}
          canDownloadDesktopCompanion={data?.canDownloadDesktopCompanion}
        />
      </TabPanel>

      <TabPanel id={SharingPopoverTab.ActionLog}>
        <ActionLogSection />
      </TabPanel>
    </TabsProvider>
  );
};

interface StartPanelProps {
  readonly tabListRef: RefObject<HTMLDivElement | null>;
  readonly runtimeTabListRef: RefObject<HTMLDivElement | null>;
  /** Shows the sub-tab of the location */
  readonly onShowRuntimeLocation: (
    location: SharingPopoverRuntimeLocation,
  ) => void;
}

const StartPanel = ({
  tabListRef,
  runtimeTabListRef,
  onShowRuntimeLocation,
}: StartPanelProps) => {
  const { setActiveTab } = useTabsContext();

  /**
   * The link disappears with its panel, thus the focus goes to the new tab,
   * or to the new sub-tab
   */
  const openLocation = (location: SharingPopoverLocation) => {
    flushSync(() => {
      setActiveTab(location.tab);
      if (location.tab === SharingPopoverTab.Runtimes)
        onShowRuntimeLocation(location);
    });
    const activeTabList =
      location.tab === SharingPopoverTab.Runtimes
        ? runtimeTabListRef.current
        : tabListRef.current;
    activeTabList
      ?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
      ?.focus();
  };

  return <StartSection onOpenLocation={openLocation} />;
};

interface ServerStateProps {
  readonly isPending: boolean;
  readonly error: ComponentProps<typeof QueryErrorNote>["error"] | null;
  readonly onRetry: () => void;
}

const ServerState = ({ isPending, error, onRetry }: ServerStateProps) => {
  if (isPending)
    return (
      <p className="flex items-center gap-2 text-sm text-neutral-500">
        <AsciiSpinner />
        Lade die Daten …
      </p>
    );

  if (!error) return null;

  return (
    <div role="alert" className="mb-4">
      <QueryErrorNote
        error={error}
        fallbackText="Die Daten konnten nicht geladen werden."
        onRetry={onRetry}
      />
    </div>
  );
};
