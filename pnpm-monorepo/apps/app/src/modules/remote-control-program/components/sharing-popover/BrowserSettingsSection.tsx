"use client";

import Note from "@/modules/common/components/Note";
import Tab from "@/modules/common/components/tabs/Tab";
import TabPanel from "@/modules/common/components/tabs/TabPanel";
import { TabsProvider } from "@/modules/common/components/tabs/TabsContext";
import { ConnectorId } from "@sam-monorepo/domain";
import { LogFolderState } from "../../runtime/types";
import { useBrowserRuntime } from "../../runtime/useBrowserRuntime";
import {
  BROWSER_NOT_SUPPORTED_TEXT,
  RUNTIME_TAB_NOT_ANSWERING_TEXT,
} from "../../utils/remoteControlProgramTexts";
import { BrowserRuntimeControl } from "./BrowserRuntimeControl";
import { LOG_FILE_CONNECTOR_LABEL } from "./catalogTexts";
import { LogFileConnectorControl } from "./LogFileConnectorControl";
import {
  SharingPopoverSection,
  SharingPopoverSubsection,
} from "./SharingPopoverSection";
import {
  SHARING_POPOVER_RUNTIME_TAB_LABELS,
  SharingPopoverRuntimeTab,
} from "./SharingPopoverTab";
import { SharingPopoverTabList } from "./SharingPopoverTabList";

/**
 * The browser runtime of this browser and one sub-tab for each of its
 * connectors. The section does not depend on the data of the server: the
 * popover shows it also while that data loads or when the read failed.
 */
export const BrowserSettingsSection = () => {
  const runtime = useBrowserRuntime();

  if (!runtime) return null;

  const folderState = runtime.state.folder.state;

  return (
    <SharingPopoverSection
      heading={
        SHARING_POPOVER_RUNTIME_TAB_LABELS[SharingPopoverRuntimeTab.Browser]
      }
    >
      {folderState === LogFolderState.NotSupported ? (
        <Note type="info" message={BROWSER_NOT_SUPPORTED_TEXT} />
      ) : folderState === LogFolderState.RuntimeTabNotAnswering ? (
        <Note type="warning" message={RUNTIME_TAB_NOT_ANSWERING_TEXT} />
      ) : (
        <>
          <BrowserRuntimeControl runtime={runtime} />

          <SharingPopoverSubsection heading="Connectors">
            <TabsProvider initialActiveTab={ConnectorId.LogFile}>
              <SharingPopoverTabList>
                <Tab id={ConnectorId.LogFile}>{LOG_FILE_CONNECTOR_LABEL}</Tab>
              </SharingPopoverTabList>

              <TabPanel id={ConnectorId.LogFile}>
                <LogFileConnectorControl runtime={runtime} />
              </TabPanel>
            </TabsProvider>
          </SharingPopoverSubsection>
        </>
      )}
    </SharingPopoverSection>
  );
};
