import { env } from "@/env";
import { LogLevel, type LogEntry } from "./types";

const getConsoleMethod = (level: LogLevel) => {
  switch (level) {
    case LogLevel.Info:
      return console.info;
    case LogLevel.Warn:
      return console.warn;
    case LogLevel.Error:
      return console.error;
    default:
      throw new Error(`Unknown level: ${level satisfies never}`);
  }
};

export const logToConsole = (logEntry: LogEntry) => {
  const consoleMethod = getConsoleMethod(logEntry.level);

  consoleMethod(
    env.NODE_ENV === "production" ? JSON.stringify(logEntry) : logEntry,
  );
};
