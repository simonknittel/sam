import { AsciiSpinner } from "@/modules/common/components/AsciiSpinner";

export const FriendListLoading = () => (
  <p className="flex items-center gap-2 text-sm text-neutral-500">
    <AsciiSpinner />
    Lade …
  </p>
);
