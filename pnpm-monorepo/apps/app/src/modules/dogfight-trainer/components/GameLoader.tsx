"use client";

import dynamic from "next/dynamic";

export const GameLoader = dynamic(() => import("./Game"), {
  ssr: false,
});
