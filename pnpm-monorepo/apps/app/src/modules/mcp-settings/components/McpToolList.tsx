"use client";

import { Button2, Button2Variant } from "@/modules/common/components/Button2";
import { PopoverBaseUI } from "@/modules/common/components/PopoverBaseUI";
import type { McpToolGroup } from "@sam-monorepo/api-contract";
import clsx from "clsx";
import { useOptimistic } from "react";
import { FaInfoCircle } from "react-icons/fa";
import { updateMcpToolGroupSetting } from "../actions/updateMcpToolGroupSetting";
import { updateMcpToolSetting } from "../actions/updateMcpToolSetting";
import { McpSwitch } from "./McpSwitch";

interface Props {
  readonly grantId: string;
  readonly toolGroups: readonly McpToolGroup[];
  readonly disabledToolNames: readonly string[];
  readonly disabledToolGroups: readonly string[];
}

export const McpToolList = ({
  grantId,
  toolGroups,
  disabledToolNames,
  disabledToolGroups,
}: Props) => {
  const disabledToolNameSet = new Set(disabledToolNames);

  return (
    <div className="flex flex-col gap-6">
      {toolGroups.map((toolGroup) => (
        <McpToolGroupSection
          key={toolGroup.group}
          grantId={grantId}
          toolGroup={toolGroup}
          disabledToolNames={disabledToolNameSet}
          isEnabled={!disabledToolGroups.includes(toolGroup.group)}
        />
      ))}
    </div>
  );
};

interface McpToolGroupSectionProps {
  readonly grantId: string;
  readonly toolGroup: McpToolGroup;
  readonly disabledToolNames: ReadonlySet<string>;
  readonly isEnabled: boolean;
}

const McpToolGroupSection = ({
  grantId,
  toolGroup: { group, title, tools },
  disabledToolNames,
  isEnabled,
}: McpToolGroupSectionProps) => {
  const [optimisticIsEnabled, setOptimisticIsEnabled] =
    useOptimistic(isEnabled);

  return (
    <section>
      <div className="flex items-center gap-4 border-b border-white/5 pb-2">
        <h3 className="min-w-0 flex-1 font-mono font-bold uppercase">
          {title}
        </h3>

        <McpSwitch
          className="flex-none"
          label={`Alle Tools: ${title}`}
          action={updateMcpToolGroupSetting}
          fields={{ grantId, toolGroup: group }}
          isEnabled={optimisticIsEnabled}
          onChange={setOptimisticIsEnabled}
        />
      </div>

      <ul className="flex flex-col divide-y divide-white/5">
        {tools.map((tool) => (
          <McpToolRow
            key={tool.name}
            grantId={grantId}
            tool={tool}
            isEnabled={!disabledToolNames.has(tool.name)}
            isGroupEnabled={optimisticIsEnabled}
          />
        ))}
      </ul>
    </section>
  );
};

interface McpToolRowProps {
  readonly grantId: string;
  readonly tool: McpToolGroup["tools"][number];
  readonly isEnabled: boolean;
  readonly isGroupEnabled: boolean;
}

const McpToolRow = ({
  grantId,
  tool,
  isEnabled,
  isGroupEnabled,
}: McpToolRowProps) => {
  const [optimisticIsEnabled, setOptimisticIsEnabled] =
    useOptimistic(isEnabled);

  return (
    <li className="flex items-center gap-4 py-2">
      <div className="min-w-0 flex-1">
        <div className="flex items-start gap-1">
          <h4 className={clsx("font-bold", { "opacity-50": !isGroupEnabled })}>
            {tool.title}
          </h4>

          <PopoverBaseUI
            title={`Beschreibung: ${tool.title}`}
            triggerTitle={`Beschreibung: ${tool.title}`}
            triggerRender={<Button2 variant={Button2Variant.IconOnly} />}
            // The button is higher than the line of the title
            triggerClassName="-my-1 flex-none"
            trigger={<FaInfoCircle />}
            childrenClassName="max-w-80 text-sm"
          >
            {tool.description}
          </PopoverBaseUI>
        </div>

        <code
          className={clsx(
            "block font-mono text-xs break-all text-neutral-500",
            {
              "opacity-50": !isGroupEnabled,
            },
          )}
        >
          {tool.name}
        </code>
      </div>

      <McpSwitch
        className="flex-none"
        label={tool.title}
        action={updateMcpToolSetting}
        fields={{ grantId, toolName: tool.name }}
        isEnabled={optimisticIsEnabled}
        onChange={setOptimisticIsEnabled}
        disabled={!isGroupEnabled}
      />
    </li>
  );
};
