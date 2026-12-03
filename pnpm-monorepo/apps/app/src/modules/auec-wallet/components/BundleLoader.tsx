"use client";

import dynamic from "next/dynamic";

/** The graph library loads only on this page, and only in the browser */
export const BundleLoader = dynamic(
  () => import("./AuecWallet").then((mod) => mod.AuecWallet),
  { ssr: false },
);
