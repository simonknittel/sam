import type { TableOfContentsItem } from "@/modules/common/components/layouts/SidebarLayout/TableOfContents";

/**
 * The tiles of the page of an external app. The id is the fragment of the
 * link.
 */
export const EXTERNAL_APP_SECTIONS = {
  details: { id: "allgemein", label: "Allgemein" },
  image: { id: "screenshot", label: "Screenshot" },
  visibility: { id: "sichtbarkeit", label: "Sichtbarkeit" },
  team: { id: "verantwortliche", label: "Verantwortliche" },
  iframe: { id: "iframe", label: "Iframe" },
  token: { id: "anmeldung", label: "Anmeldung" },
  dangerZone: { id: "danger-zone", label: "Danger Zone" },
} as const satisfies Record<string, TableOfContentsItem>;
