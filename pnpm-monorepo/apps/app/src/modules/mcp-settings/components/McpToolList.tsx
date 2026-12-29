import type { McpToolGroup } from "@sam-monorepo/api-contract";
import { McpToolSwitch } from "./McpToolSwitch";

interface Props {
  readonly grantId: string;
  readonly toolGroups: readonly McpToolGroup[];
  readonly disabledToolNames: readonly string[];
}

export const McpToolList = ({
  grantId,
  toolGroups,
  disabledToolNames,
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
        />
      ))}
    </div>
  );
};

interface McpToolGroupSectionProps {
  readonly grantId: string;
  readonly toolGroup: McpToolGroup;
  readonly disabledToolNames: ReadonlySet<string>;
}

const McpToolGroupSection = ({
  grantId,
  toolGroup,
  disabledToolNames,
}: McpToolGroupSectionProps) => {
  return (
    <section>
      <h3 className="border-b border-white/5 pb-2 font-mono font-bold uppercase">
        {toolGroup.title}
      </h3>

      <ul className="flex flex-col divide-y divide-white/5">
        {toolGroup.tools.map((tool) => (
          <McpToolRow
            key={tool.name}
            grantId={grantId}
            tool={tool}
            isEnabled={!disabledToolNames.has(tool.name)}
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
}

const McpToolRow = ({ grantId, tool, isEnabled }: McpToolRowProps) => {
  return (
    <li className="flex items-center gap-4 py-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <h4 className="font-bold">{tool.title}</h4>
          <code className="font-mono text-xs break-all text-neutral-500">
            {tool.name}
          </code>
        </div>

        <p className="mt-1 max-w-prose text-sm text-neutral-500">
          {tool.description}
        </p>
      </div>

      <McpToolSwitch
        className="flex-none"
        grantId={grantId}
        toolName={tool.name}
        toolTitle={tool.title}
        isEnabled={isEnabled}
      />
    </li>
  );
};
