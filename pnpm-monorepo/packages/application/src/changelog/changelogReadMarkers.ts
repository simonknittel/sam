import { getLocalDateKey, ORGANIZATION_TIMEZONE } from "@sam-monorepo/domain";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { isChangelogEntryReadable } from "./isChangelogEntryReadable.js";

const listReadableTrackedEntries = (
  context: ApplicationContext,
  actor: Actor,
) =>
  (context.changelog?.listTrackedEntries() ?? []).filter((entry) =>
    isChangelogEntryReadable(actor, entry),
  );

/**
 * Checks against all tracked entries, without the cutoff of the actor: the
 * changelog page shows fewer entries, thus do not replace the list with the
 * list of the page
 */
export const findReadableChangelogEntryKeys = (
  context: ApplicationContext,
  actor: Actor,
  keys: readonly string[],
): string[] => {
  const readableKeys = new Set(
    listReadableTrackedEntries(context, actor).map((entry) => entry.key),
  );

  return keys.filter((key) => readableKeys.has(key));
};

/**
 * Entries published before a citizen joined are not new to them, so only
 * entries of the confirmation day itself and later are tracked. Citizens
 * without a confirmed email (admins bypassing the confirmation) have no
 * cutoff and see every tracked entry as new.
 */
const findTrackedKeysSince = (
  context: ApplicationContext,
  actor: Actor,
): string[] => {
  const cutoffDate = actor.emailConfirmedAt
    ? getLocalDateKey(actor.emailConfirmedAt, ORGANIZATION_TIMEZONE)
    : null;

  return listReadableTrackedEntries(context, actor)
    .filter((entry) => !cutoffDate || entry.date >= cutoffDate)
    .map((entry) => entry.key);
};

const findNewKeys = async (
  context: ApplicationContext,
  actor: Actor,
  keys: readonly string[] | null,
): Promise<string[]> => {
  const citizenId = actor.citizen?.id;
  if (!citizenId) return [];

  const candidateKeys = keys ? new Set(keys) : null;
  const trackedKeys = findTrackedKeysSince(context, actor).filter(
    (key) => !candidateKeys || candidateKeys.has(key),
  );
  if (trackedKeys.length === 0) return [];

  const markers = await context.prisma.readMarker.findMany({
    where: { citizenId, changelogEntryKey: { in: trackedKeys } },
    select: { changelogEntryKey: true },
  });
  const readKeys = new Set(markers.map((marker) => marker.changelogEntryKey));

  return trackedKeys.filter((key) => !readKeys.has(key));
};

export const findNewChangelogEntryKeys = (
  context: ApplicationContext,
  actor: Actor,
  keys: readonly string[],
) => findNewKeys(context, actor, keys);

export const findAllNewChangelogEntryKeys = (
  context: ApplicationContext,
  actor: Actor,
) => findNewKeys(context, actor, null);

export const countNewChangelogEntries = async (
  context: ApplicationContext,
  actor: Actor,
) => (await findAllNewChangelogEntryKeys(context, actor)).length;
