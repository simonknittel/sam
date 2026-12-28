export enum LogLevel {
  Info = "info",
  Warn = "warn",
  Error = "error",
}

export interface LogEntry {
  /** ISO string */
  timestamp: string;
  level: LogLevel;
  message: string;
  host: string;
  stack?: string;
  commitSha?: string;
  /** The active span, with the names of the log data model of OpenTelemetry */
  trace_id?: string;
  span_id?: string;
  /** The other arguments of the log call, each `Error` serialized */
  [key: string]: unknown;
}
