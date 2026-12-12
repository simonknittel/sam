import {
  WikiPageEventScope,
  WikiPageUploadability,
} from "@sam-monorepo/database/browser";
import type { EventWikiPagePermissionSource } from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import type { EventWikiContextPosition } from "../queries/getEventWikiContext";
import { resolveEventWikiPageAccess } from "./resolveEventWikiPageAccess";
import { WikiPageAccessReason } from "./resolveWikiPageEffectivePermissions";

const page = (
  overrides: Partial<EventWikiPagePermissionSource> & { id: string },
): EventWikiPagePermissionSource => ({
  parentId: null,
  eventReadScope: WikiPageEventScope.INHERIT,
  eventReadScopePositionId: null,
  eventEditScope: WikiPageEventScope.INHERIT,
  eventEditScopePositionId: null,
  imageUploadability: WikiPageUploadability.INHERIT,
  attachmentUploadability: WikiPageUploadability.INHERIT,
  ...overrides,
});

const positions: EventWikiContextPosition[] = [
  {
    id: "marine",
    parentPositionId: null,
    citizenId: null,
    name: "Marine",
    order: 0,
  },
  {
    id: "boarding",
    parentPositionId: "marine",
    citizenId: null,
    name: "Enterkommando",
    order: 0,
  },
];

const titles: Record<string, string> = { root: "Briefing", child: "Ablauf" };

const resolve = (
  pages: EventWikiPagePermissionSource[],
  pageId: string,
  participationEnabled = true,
) =>
  resolveEventWikiPageAccess(pages, pageId, {
    participationEnabled,
    positions,
    titleOf: (id) => titles[id],
  });

const audience = (groups: ReturnType<typeof resolve>) =>
  groups
    .find((group) => group.reason === WikiPageAccessReason.EventAudience)
    ?.entries.map(({ label, note, canRead, canEdit }) => ({
      label,
      note,
      canRead,
      canEdit,
    }));

describe("resolveEventWikiPageAccess", () => {
  test("each audience shows only what it gets beyond the wider one", () => {
    const groups = resolve(
      [
        page({
          id: "root",
          eventReadScope: WikiPageEventScope.ALL,
          eventEditScope: WikiPageEventScope.PARTICIPANTS,
        }),
      ],
      "root",
    );

    expect(audience(groups)).toEqual([
      {
        label: "Alle mit Event-Zugriff",
        note: undefined,
        canRead: true,
        canEdit: false,
      },
      {
        label: "Eventteilnehmer",
        note: undefined,
        canRead: true,
        canEdit: true,
      },
    ]);
    expect(groups.at(-1)).toMatchObject({
      reason: WikiPageAccessReason.Manager,
      entries: [
        { label: "Organisator", canRead: true, canEdit: true, canAdmin: true },
        { label: "Event-Manager" },
        { label: "Rollen mit „Events verwalten“" },
      ],
    });
  });

  test("a parent that only a lineup branch can read limits a page for everybody", () => {
    const groups = resolve(
      [
        page({
          id: "root",
          eventReadScope: WikiPageEventScope.POSITION,
          eventReadScopePositionId: "marine",
          eventEditScope: WikiPageEventScope.MANAGERS,
        }),
        page({
          id: "child",
          parentId: "root",
          eventReadScope: WikiPageEventScope.ALL,
        }),
      ],
      "child",
    );

    expect(audience(groups)).toEqual([
      {
        label: "Aufstellung „Marine“",
        note: undefined,
        canRead: true,
        canEdit: false,
      },
    ]);
  });

  test("an inner branch shows up only if it gets more than its outer branch", () => {
    const groups = resolve(
      [
        page({
          id: "root",
          eventReadScope: WikiPageEventScope.POSITION,
          eventReadScopePositionId: "marine",
          eventEditScope: WikiPageEventScope.MANAGERS,
        }),
        page({
          id: "child",
          parentId: "root",
          eventEditScope: WikiPageEventScope.POSITION,
          eventEditScopePositionId: "boarding",
        }),
      ],
      "child",
    );

    expect(audience(groups)).toEqual([
      {
        label: "Aufstellung „Marine“",
        note: 'geerbt von "Briefing"',
        canRead: true,
        canEdit: false,
      },
      {
        label: "Aufstellung „Enterkommando“",
        note: undefined,
        canRead: true,
        canEdit: true,
      },
    ]);
  });

  test("without participation only the managers have access", () => {
    const groups = resolve(
      [
        page({
          id: "root",
          eventReadScope: WikiPageEventScope.PARTICIPANTS,
          eventEditScope: WikiPageEventScope.MANAGERS,
        }),
      ],
      "root",
      false,
    );

    expect(audience(groups)).toBeUndefined();
    expect(groups).toHaveLength(1);
  });
});
