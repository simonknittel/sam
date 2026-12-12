// The browser-safe entry keeps the Prisma runtime (and its Node builtins)
// out of client bundles — domain is imported from client components too.
import {
  WikiPageEditability,
  WikiPageNamespace,
  WikiPageUploadability,
  WikiPageVisibility,
} from "@sam-monorepo/database/browser";

/**
 * The locked root page of a briefing (see `isEventWikiRootPage()`). Own
 * settings without grants give only the managers access, which keeps the
 * tab hidden until the organizer deliberately publishes it.
 */
export const buildBriefingRootPageSeed = () => ({
  namespace: WikiPageNamespace.EVENT,
  title: "BRIEFING",
  slug: "briefing",
  visibility: WikiPageVisibility.RESTRICTED,
  editability: WikiPageEditability.RESTRICTED,
  imageUploadability: WikiPageUploadability.RESTRICTED,
  attachmentUploadability: WikiPageUploadability.RESTRICTED,
});
