"use client";

import dynamic from "next/dynamic";
import { FriendListLoading } from "./FriendListLoading";

/**
 * `FriendListContent` with its own chunk: the shell is on each page, and the
 * content loads only when the popover opens for the first time
 */
export const LazyFriendListContent = dynamic(
  () =>
    import("./FriendListContent").then((module) => module.FriendListContent),
  { ssr: false, loading: () => <FriendListLoading /> },
);
