"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  httpBatchStreamLink,
  httpLink,
  loggerLink,
  splitLink,
} from "@trpc/client";
import { createTRPCReact } from "@trpc/react-query";
import { type inferRouterInputs, type inferRouterOutputs } from "@trpc/server";
import { useState } from "react";
import SuperJSON from "superjson";
import { type AppRouter } from "../server/api/root";
import { isKeepaliveRequest } from "./keepaliveRequest";

const LINK_OPTIONS = { transformer: SuperJSON, url: "/api/trpc" } as const;

const createQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: {
        /**
         * The library defaults refetch every mounted query when the tab
         * regains focus or the network comes back. All queries hit uncached
         * serverless functions, so this produces redundant traffic;
         * mutations invalidate explicitly where freshness matters.
         */
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
      },
    },
  });

let clientQueryClientSingleton: QueryClient | undefined = undefined;
const getQueryClient = () => {
  if (typeof window === "undefined") {
    return createQueryClient();
  }
  return (clientQueryClientSingleton ??= createQueryClient());
};

export const api = createTRPCReact<AppRouter>();

export type RouterInputs = inferRouterInputs<AppRouter>;

export type RouterOutputs = inferRouterOutputs<AppRouter>;

export function TRPCReactProvider(props: { children: React.ReactNode }) {
  const queryClient = getQueryClient();

  const [trpcClient] = useState(() =>
    api.createClient({
      links: [
        loggerLink({
          enabled: (op) =>
            process.env.NODE_ENV === "development" ||
            (op.direction === "down" && op.result instanceof Error),
        }),
        splitLink({
          condition: isKeepaliveRequest,
          // No batch: it starts with a timer, and a closing page runs no timer
          true: httpLink({
            ...LINK_OPTIONS,
            fetch: (url, options) =>
              fetch(url, { ...options, keepalive: true }),
          }),
          false: httpBatchStreamLink(LINK_OPTIONS),
        }),
      ],
    }),
  );

  return (
    <QueryClientProvider client={queryClient}>
      <api.Provider client={trpcClient} queryClient={queryClient}>
        {props.children}
      </api.Provider>
    </QueryClientProvider>
  );
}
