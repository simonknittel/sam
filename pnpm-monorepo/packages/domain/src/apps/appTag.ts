/** The database stores the values for the external apps: never change a value */
export enum AppTag {
  Economics = "economics",
  Fun = "fun",
  RemoteControlProgram = "remote_control_program",
  Security = "security",
  System = "system",
}

export const APP_TAG_LABELS: Readonly<Record<AppTag, string>> = {
  [AppTag.Economics]: "Economics",
  [AppTag.Fun]: "Fun",
  [AppTag.RemoteControlProgram]: "Remote Control Program",
  [AppTag.Security]: "Security",
  [AppTag.System]: "System",
};
