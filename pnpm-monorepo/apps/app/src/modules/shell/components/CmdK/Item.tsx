import { Command } from "cmdk";
import type { ReactElement } from "react";

interface Props {
  /** Unique in the list */
  readonly id: string;
  readonly icon: ReactElement;
  readonly label: string;
  /** The app of a sub-entry that is not on the page of its app */
  readonly appLabel?: string;
  readonly onSelect: () => void;
}

/**
 * The icon is a child and not a copy of `cloneElement()`: the icons of the
 * apps come from the server, and the client can get such an element as a lazy
 * reference, which `cloneElement()` cannot copy.
 */
export const Item = ({ id, icon, label, appLabel, onSelect }: Props) => {
  return (
    <Command.Item value={id} onSelect={onSelect}>
      <span className="flex-none text-sm text-neutral-500">{icon}</span>

      {label}

      {appLabel && (
        <span className="ml-auto flex-none text-xs text-neutral-500">
          {appLabel}
        </span>
      )}
    </Command.Item>
  );
};
