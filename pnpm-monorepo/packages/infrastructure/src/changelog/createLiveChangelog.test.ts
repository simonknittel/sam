import type { TrackedChangelogEntry } from "@sam-monorepo/application";
import { ChangelogEntryKind } from "@sam-monorepo/domain";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  createLiveChangelog,
  createTrackedChangelogEntriesAnswer,
} from "./createLiveChangelog.js";

const ENTRIES: readonly TrackedChangelogEntry[] = [
  {
    key: "2027-01-10-schiffe-löschen",
    date: "2027-01-10",
    title: "Schiffe löschen",
    kind: ChangelogEntryKind.New,
    requiresAuth: null,
  },
  {
    key: "2027-01-11-meldungen",
    date: "2027-01-11",
    title: "Meldungen im Wiki",
    kind: ChangelogEntryKind.Change,
    requiresAuth: { resource: "wiki", operation: "manage" },
  },
];

const fetchMock = vi.fn<typeof fetch>();

const listTrackedEntries = () =>
  createLiveChangelog({
    baseUrl: "https://sam.example.com",
    requestTimeoutMilliseconds: 1_000,
  }).listTrackedEntries();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test("reads the entries that the app answers with", async () => {
  fetchMock.mockResolvedValue(
    Response.json(createTrackedChangelogEntriesAnswer(ENTRIES)),
  );

  await expect(listTrackedEntries()).resolves.toEqual([
    {
      key: "2027-01-10-schiffe-löschen",
      date: "2027-01-10",
      title: "Schiffe löschen",
      kind: ChangelogEntryKind.New,
      requiredPermissionString: null,
    },
    {
      key: "2027-01-11-meldungen",
      date: "2027-01-11",
      title: "Meldungen im Wiki",
      kind: ChangelogEntryKind.Change,
      requiredPermissionString: "wiki;manage",
    },
  ]);
  expect(String(fetchMock.mock.calls[0]?.[0])).toBe(
    "https://sam.example.com/api/changelog/tracked-entries",
  );
});

/** Such an entry must not notify everybody */
test.each([
  ["without the permission field", {}],
  ["with an unknown permission", { required_permission: "unknown;read" }],
])("rejects an entry %s", async (_, permission) => {
  fetchMock.mockResolvedValue(
    Response.json({
      entries: [
        {
          key: "2027-01-10-schiffe-löschen",
          date: "2027-01-10",
          title: "Schiffe löschen",
          kind: "new",
          ...permission,
        },
      ],
    }),
  );

  await expect(listTrackedEntries()).rejects.toThrow("required_permission");
});

test("rejects an answer with an error status", async () => {
  fetchMock.mockResolvedValue(new Response("Not Found", { status: 404 }));

  await expect(listTrackedEntries()).rejects.toThrow("404");
});
