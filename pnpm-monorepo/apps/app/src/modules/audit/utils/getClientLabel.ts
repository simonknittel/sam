interface Client {
  readonly name: string;
  readonly customName: string | null;
}

/** For example "Laptop (Claude Code)" */
export const getClientLabel = ({ name, customName }: Client) =>
  customName ? `${customName} (${name})` : name;
