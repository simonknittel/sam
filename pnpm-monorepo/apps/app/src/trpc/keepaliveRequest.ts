import type { Operation } from "@trpc/client";

/**
 * The context of a request that must also reach the server while the page
 * closes. Only for small requests: the browser limits the size of their
 * bodies.
 */
export const KEEPALIVE_REQUEST_CONTEXT = { isKeepalive: true } as const;

export const isKeepaliveRequest = ({ context }: Operation) =>
  context.isKeepalive === true;
