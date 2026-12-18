import type { ReactNode } from "react";

interface Props {
  /** The list items */
  readonly children: ReactNode;
}

export const FriendItems = ({ children }: Props) => (
  <ul className="flex flex-col gap-1">{children}</ul>
);
