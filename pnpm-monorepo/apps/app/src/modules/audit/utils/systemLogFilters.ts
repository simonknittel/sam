import {
  choiceFilter,
  dateRangeFilter,
  defineListFilters,
  multiChoiceFilter,
} from "@/modules/common/utils/listFilters";
import { AuditEventAccess } from "@sam-monorepo/application";
import {
  AuditEventDefinitions,
  getSystemLogGroupLabel,
} from "./AuditEventTypes";

export enum SystemLogVolume {
  WithoutHighVolume = "normal",
  All = "all",
}

export enum SystemLogOrigin {
  All = "all",
  Mcp = "mcp",
}

export const systemLogFilters = defineListFilters(
  {
    period: dateRangeFilter({ label: "Zeitraum" }),
    volume: choiceFilter({
      label: "Umfang",
      choices: [
        { value: SystemLogVolume.WithoutHighVolume, label: "Reduziert" },
        { value: SystemLogVolume.All, label: "Alle" },
      ],
      defaultValue: SystemLogVolume.WithoutHighVolume,
    }),
    origin: choiceFilter({
      label: "Quelle",
      choices: [
        { value: SystemLogOrigin.All, label: "Alle" },
        { value: SystemLogOrigin.Mcp, label: "MCP" },
      ],
      defaultValue: SystemLogOrigin.All,
    }),
    access: choiceFilter({
      label: "Zugriff",
      choices: [
        { value: AuditEventAccess.Write, label: "Schreiben" },
        { value: AuditEventAccess.Read, label: "Lesen" },
        { value: AuditEventAccess.All, label: "Alle" },
      ],
      defaultValue: AuditEventAccess.Write,
    }),
    /** A selected type always shows, also a high-volume type or a read type */
    type: multiChoiceFilter({
      label: "Type",
      choices: Object.values(AuditEventDefinitions).map(({ type, app }) => ({
        value: type,
        label: type,
        group: getSystemLogGroupLabel(app),
      })),
    }),
    /** The choices are the users of the events */
    createdById: multiChoiceFilter({ label: "User" }),
    /** The choices are the connected clients of the events */
    connectionId: multiChoiceFilter({ label: "Client" }),
  },
  { cursorPagination: true },
);
