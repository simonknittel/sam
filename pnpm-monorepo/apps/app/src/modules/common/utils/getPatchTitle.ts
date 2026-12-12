interface Patch {
  readonly version: string;
  readonly name: string | null;
}

export const getPatchTitle = ({ version, name }: Patch) =>
  name ? `Patch ${version}: ${name}` : `Patch ${version}`;
