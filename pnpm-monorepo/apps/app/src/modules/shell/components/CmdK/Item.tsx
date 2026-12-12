import { Command } from "cmdk";
import { useRouter } from "next/navigation";
import type { Dispatch, ReactElement, SetStateAction } from "react";

interface ItemBaseProps {
  readonly icon?: ReactElement;
  readonly hideIconPlaceholder?: boolean;
  readonly label: string;
  readonly keywords?: readonly string[];
  readonly section?: string;
}

interface ItemIconProps {
  readonly icon?: ReactElement;
  readonly hideIconPlaceholder: boolean;
}

/**
 * A wrapper and not `cloneElement()`: the icons of the apps come from the
 * server, and the client can get such an element as a lazy reference, which
 * `cloneElement()` cannot copy.
 */
const ItemIcon = ({ icon, hideIconPlaceholder }: ItemIconProps) => {
  if (icon)
    return <span className="flex-none text-sm text-neutral-500">{icon}</span>;

  if (hideIconPlaceholder) return null;

  return <div className="size-4" />;
};

interface LinkItemProps extends ItemBaseProps {
  readonly href: string;
  readonly setSearch: Dispatch<SetStateAction<string>>;
  readonly setOpen: Dispatch<SetStateAction<boolean>>;
}

export const LinkItem = ({
  href,
  icon,
  hideIconPlaceholder = false,
  label,
  keywords,
  section,
  setOpen,
  setSearch,
}: LinkItemProps) => {
  const router = useRouter();

  return (
    <Command.Item
      keywords={keywords && [...keywords]}
      onSelect={() => {
        router.push(href);
        setOpen(false);
        setSearch("");
      }}
    >
      <ItemIcon icon={icon} hideIconPlaceholder={hideIconPlaceholder} />

      {label}

      {section && <span className="text-xs text-neutral-500">{section}</span>}
    </Command.Item>
  );
};

interface PageItemProps extends ItemBaseProps {
  readonly setSearch: Dispatch<SetStateAction<string>>;
  readonly setPages: () => void;
}

export const PageItem = ({
  icon,
  label,
  hideIconPlaceholder = false,
  keywords,
  section,
  setPages,
  setSearch,
}: PageItemProps) => {
  return (
    <Command.Item
      keywords={keywords && [...keywords]}
      onSelect={() => {
        setPages();
        setSearch("");
      }}
    >
      <ItemIcon icon={icon} hideIconPlaceholder={hideIconPlaceholder} />

      {label}

      {section && <span className="text-xs text-neutral-500">{section}</span>}
    </Command.Item>
  );
};

interface CommandItemProps extends ItemBaseProps {
  readonly onSelect: () => void;
}

export const CommandItem = ({
  icon,
  label,
  hideIconPlaceholder = false,
  keywords,
  section,
  onSelect,
}: CommandItemProps) => {
  return (
    <Command.Item keywords={keywords && [...keywords]} onSelect={onSelect}>
      <ItemIcon icon={icon} hideIconPlaceholder={hideIconPlaceholder} />

      {label}

      {section && <span className="text-xs text-neutral-500">{section}</span>}
    </Command.Item>
  );
};
