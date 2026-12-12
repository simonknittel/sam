import { WikiPageUploadability } from "@sam-monorepo/database/browser";
import {
  BriefingAudienceKind,
  toBriefingPageAccessFields,
  type BriefingAudience,
  type BriefingPageAccessSource,
} from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import type { EventWikiContextPosition } from "../queries/getEventWikiContext";
import { resolveEventWikiPageAccess } from "./resolveEventWikiPageAccess";
import { WikiPageAccessReason } from "./resolveWikiPageEffectivePermissions";

const INHERIT: BriefingAudience = {
  kind: BriefingAudienceKind.Inherit,
  positionId: null,
};

const audienceOf = (
  kind: BriefingAudienceKind,
  positionId: string | null = null,
): BriefingAudience => ({ kind, positionId });

const page = ({
  id,
  parentId,
  view = INHERIT,
  edit = INHERIT,
}: {
  readonly id: string;
  readonly parentId?: string;
  readonly view?: BriefingAudience;
  readonly edit?: BriefingAudience;
}): BriefingPageAccessSource => ({
  id,
  parentId: parentId ?? null,
  ...toBriefingPageAccessFields(view, edit),
  imageUploadability: WikiPageUploadability.INHERIT,
  attachmentUploadability: WikiPageUploadability.INHERIT,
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
  pages: BriefingPageAccessSource[],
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
          view: audienceOf(BriefingAudienceKind.All),
          edit: audienceOf(BriefingAudienceKind.Participants),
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
          view: audienceOf(BriefingAudienceKind.Position, "marine"),
          edit: audienceOf(BriefingAudienceKind.Managers),
        }),
        page({
          id: "child",
          parentId: "root",
          view: audienceOf(BriefingAudienceKind.All),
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
          view: audienceOf(BriefingAudienceKind.Position, "marine"),
          edit: audienceOf(BriefingAudienceKind.Managers),
        }),
        page({
          id: "child",
          parentId: "root",
          edit: audienceOf(BriefingAudienceKind.Position, "boarding"),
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
          view: audienceOf(BriefingAudienceKind.Participants),
          edit: audienceOf(BriefingAudienceKind.Managers),
        }),
      ],
      "root",
      false,
    );

    expect(audience(groups)).toBeUndefined();
    expect(groups).toHaveLength(1);
  });
});
