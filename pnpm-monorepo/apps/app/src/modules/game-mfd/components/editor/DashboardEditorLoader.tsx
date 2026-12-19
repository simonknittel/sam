"use client";

import dynamic from "next/dynamic";

/** Only in the browser: the grid needs the size of the window */
export const DashboardEditorLoader = dynamic(
  () => import("./DashboardEditor").then((module) => module.DashboardEditor),
  { ssr: false },
);
