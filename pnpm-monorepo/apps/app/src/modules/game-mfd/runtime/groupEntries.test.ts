import {
  DashboardGroupSource,
  MAXIMUM_DASHBOARD_GROUP_ENTRIES,
} from "@sam-monorepo/domain";
import { describe, expect, test } from "vitest";
import {
  GroupEntryKind,
  GroupListStatus,
  listGroupEntries,
  type GroupCandidate,
  type GroupCitizen,
} from "./groupEntries";

const VIEWER: GroupCitizen = { id: "viewer", handle: "Viewer" };

const createCandidate = (
  handle: string | null,
  fields: Partial<GroupCandidate> = {},
): GroupCandidate => ({
  citizen: { id: `id_${handle}`, handle },
  actionNames: ["v_lights"],
  isOnline: true,
  isOnSameShard: true,
  ...fields,
});

const CANDIDATES = [
  createCandidate("odin_7", { isOnSameShard: false }),
  createCandidate(null),
  createCandidate("Skadi", { isOnline: false, isOnSameShard: false }),
  createCandidate("kestrel", { actionNames: [] }),
];

const listEntries = (
  settings: Partial<Parameters<typeof listGroupEntries>[0]["settings"]>,
  candidates: readonly GroupCandidate[] = CANDIDATES,
  hasViewerShard = true,
) =>
  listGroupEntries({
    settings: {
      source: DashboardGroupSource.Everyone,
      citizen_ids: [],
      includes_viewer: false,
      ...settings,
    },
    candidates: { candidates, hasViewerShard },
    viewer: VIEWER,
    selectedCitizens: [
      { id: "id_odin_7", handle: "odin_7" },
      { id: "stranger", handle: "Stranger" },
      { id: VIEWER.id, handle: VIEWER.handle },
    ],
  });

const listNames = (settings: Parameters<typeof listEntries>[0]) =>
  listEntries(settings).entries.map(
    ({ kind, citizen }) => `${kind} ${citizen.handle}`,
  );

describe("each source lists the citizens who share with the viewer", () => {
  test("everyone, sorted by name, the citizens without a handle last", () => {
    expect(listNames({})).toEqual([
      "candidate kestrel",
      "candidate odin_7",
      "candidate Skadi",
      "candidate null",
    ]);
  });

  test("online and same shard", () => {
    expect(listNames({ source: DashboardGroupSource.Online })).toEqual([
      "candidate kestrel",
      "candidate odin_7",
      "candidate null",
    ]);
    expect(listNames({ source: DashboardGroupSource.SameShard })).toEqual([
      "candidate kestrel",
      "candidate null",
    ]);
  });

  test("same shard needs a known shard of the viewer", () => {
    expect(
      listEntries(
        { source: DashboardGroupSource.SameShard },
        CANDIDATES,
        false,
      ),
    ).toEqual({ status: GroupListStatus.NoShard, entries: [] });
  });

  test("the selection keeps its order and shows NO ACCESS without a live grant", () => {
    expect(
      listNames({
        source: DashboardGroupSource.Selection,
        citizen_ids: ["stranger", "deleted", "id_odin_7", VIEWER.id],
      }),
    ).toEqual([
      "no_access Stranger",
      "candidate odin_7",
      `viewer ${VIEWER.handle}`,
    ]);
  });
});

test("the viewer is first and once", () => {
  expect(
    listNames({
      source: DashboardGroupSource.Selection,
      citizen_ids: ["id_odin_7", VIEWER.id],
      includes_viewer: true,
    }),
  ).toEqual([`viewer ${VIEWER.handle}`, "candidate odin_7"]);
});

test("a widget lists a maximum of citizens, the viewer included", () => {
  const candidates = Array.from(
    { length: MAXIMUM_DASHBOARD_GROUP_ENTRIES + 5 },
    (_, index) => createCandidate(`citizen_${index}`),
  );
  const { entries } = listEntries({ includes_viewer: true }, candidates);

  expect(entries).toHaveLength(MAXIMUM_DASHBOARD_GROUP_ENTRIES);
  expect(entries[0]?.kind).toBe(GroupEntryKind.Viewer);
  expect(entries.at(-1)?.citizen.handle).toBe(
    `citizen_${MAXIMUM_DASHBOARD_GROUP_ENTRIES - 2}`,
  );
});

test("the list loads", () => {
  expect(
    listGroupEntries({
      settings: {
        source: DashboardGroupSource.Everyone,
        citizen_ids: [],
        includes_viewer: true,
      },
      candidates: null,
      viewer: VIEWER,
      selectedCitizens: [],
    }),
  ).toEqual({ status: GroupListStatus.Loading, entries: [] });
});
