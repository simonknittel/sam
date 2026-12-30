/** URL hostnames of the loopback interface (RFC 8252 section 7.3) */
const LOOPBACK_HOSTNAMES: readonly string[] = [
  "localhost",
  "127.0.0.1",
  // `URL.hostname` keeps the brackets of an IPv6 address
  "[::1]",
];

/** A private-use scheme in reverse domain name form (RFC 8252 section 7.1) */
const PRIVATE_USE_SCHEME = /^[a-z][a-z0-9+-]*(?:\.[a-z0-9+-]+)+:$/;

/**
 * All other schemes are refused, for example `javascript:`, `data:` and `http`
 * on a different host: a redirect to such a URI could run code on the origin of
 * the app or send the code without encryption
 */
export const isPermittedRedirectUri = (redirectUri: string) => {
  const url = URL.parse(redirectUri);
  // RFC 6749 section 3.1.2 forbids a fragment
  if (!url || redirectUri.includes("#")) return false;

  if (url.protocol === "https:") return true;
  if (url.protocol === "http:")
    return LOOPBACK_HOSTNAMES.includes(url.hostname);

  return PRIVATE_USE_SCHEME.test(url.protocol);
};
