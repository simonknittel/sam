/** Only to resolve a relative address with `URL`: no request goes to this origin */
const DUMMY_ORIGIN = "http://internal-link-validation.internal";

/**
 * Whether the address of a link stays on the origin of the app, for example
 * `/app/tasks`. `URL` resolves `//evil.example` and `/\evil.example` to a
 * different origin.
 */
export const isInternalHref = (href: string) =>
  URL.canParse(href, DUMMY_ORIGIN) &&
  new URL(href, DUMMY_ORIGIN).origin === DUMMY_ORIGIN;
