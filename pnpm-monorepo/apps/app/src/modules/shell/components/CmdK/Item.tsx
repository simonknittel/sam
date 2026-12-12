import { Command } from "cmdk";
import type { ReactElement } from "react";

interface Props {
  readonly icon: ReactElement;
  readonly label: string;
  readonly keywords?: readonly string[];
  readonly onSelect: () => void;
}

/**
 * The icon is a child and not a copy of `cloneElement()`: the icons of the
 * apps come from the server, and the client can get such an element as a lazy
 * reference, which `cloneElement()` cannot copy.
 */
export const Item = ({ icon, label, keywords, onSelect }: Props) => {
  return (
    <Command.Item keywords={keywords && [...keywords]} onSelect={onSelect}>
      <span className="flex-none text-sm text-neutral-500">{icon}</span>

      {label}
    </Command.Item>
  );
};
