"use client";

import Tab from "@/modules/common/components/tabs/Tab";
import TabList from "@/modules/common/components/tabs/TabList";
import TabPanel from "@/modules/common/components/tabs/TabPanel";
import { TabsProvider } from "@/modules/common/components/tabs/TabsContext";
import type {
  ClassificationLevel,
  NoteType,
} from "@sam-monorepo/database/browser";
import { PERMISSION_EDITOR_TABS, PermissionTab } from "@sam-monorepo/domain";
import type { ReactNode } from "react";
import type { RolePickerRole } from "../RolePicker/RolePanel";
import { NoteRuleEditor } from "./NoteRuleEditor";
import { PermissionTabContent } from "./PermissionTabContent";
import { PERMISSION_TAB_ICONS } from "./permissionTabIcons";
import { RoleRuleEditor } from "./RoleRuleEditor";

interface Props {
  readonly noteTypes: NoteType[];
  readonly classificationLevels: ClassificationLevel[];
  readonly allRoles: readonly RolePickerRole[];
}

/** The tabs of the catalog, with the editors of the rules in their tabs */
export const PermissionTabs = ({
  noteTypes,
  classificationLevels,
  allRoles,
}: Props) => {
  const ruleEditors: Partial<Record<PermissionTab, ReactNode>> = {
    [PermissionTab.Citizen]: (
      <NoteRuleEditor
        noteTypes={noteTypes}
        classificationLevels={classificationLevels}
      />
    ),
    [PermissionTab.Other]: <RoleRuleEditor roles={allRoles} />,
  };

  return (
    <TabsProvider initialActiveTab={PERMISSION_EDITOR_TABS[0]?.tab}>
      <TabList>
        {PERMISSION_EDITOR_TABS.map((tab) => (
          <PermissionTabButton key={tab.tab} tab={tab.tab} title={tab.title} />
        ))}
      </TabList>

      {PERMISSION_EDITOR_TABS.map((tab) => (
        <TabPanel key={tab.tab} id={tab.tab}>
          <PermissionTabContent tab={tab}>
            {ruleEditors[tab.tab]}
          </PermissionTabContent>
        </TabPanel>
      ))}
    </TabsProvider>
  );
};

interface PermissionTabButtonProps {
  readonly tab: PermissionTab;
  readonly title: string;
}

const PermissionTabButton = ({ tab, title }: PermissionTabButtonProps) => {
  const Icon = PERMISSION_TAB_ICONS[tab];

  return (
    <Tab id={tab}>
      <Icon /> {title}
    </Tab>
  );
};
