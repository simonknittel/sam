"use client";

import dynamic from "next/dynamic";

/** Only in the browser: the view reads the settings of the browser */
export const DashboardViewLoader = dynamic(
  () => import("./DashboardView").then((module) => module.DashboardView),
  { ssr: false },
);
