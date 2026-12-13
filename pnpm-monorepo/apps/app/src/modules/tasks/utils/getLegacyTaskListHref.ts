const LEGACY_CREATED_BY_PARAM = "created_by";

/** Only to build a relative address with `URL`: no request goes to it */
const DUMMY_ORIGIN = "http://legacy-task-list.internal";

/**
 * The filter `created_by` of the task list became `managed_by`. An old link
 * with `created_by=me` shows the tasks that the viewer manages.
 *
 * @returns the address without `created_by`, or null when the address has no
 * `created_by`
 */
export const getLegacyTaskListHref = (
  searchParams: Readonly<Record<string, string | string[] | undefined>>,
) => {
  const createdBy = searchParams[LEGACY_CREATED_BY_PARAM];
  if (createdBy === undefined) return null;

  const url = new URL("/app/tasks", DUMMY_ORIGIN);
  for (const [key, value] of Object.entries(searchParams)) {
    if (key === LEGACY_CREATED_BY_PARAM || value === undefined) continue;
    for (const item of [value].flat()) url.searchParams.append(key, item);
  }
  if ([createdBy].flat().includes("me") && !url.searchParams.has("managed_by"))
    url.searchParams.set("managed_by", "me");

  return url.pathname + url.search;
};
