const LEGACY_CREATED_BY_PARAM = "created_by";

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

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (key === LEGACY_CREATED_BY_PARAM || value === undefined) continue;
    for (const item of [value].flat()) params.append(key, item);
  }
  if ([createdBy].flat().includes("me") && !params.has("managed_by"))
    params.set("managed_by", "me");

  const query = params.toString();
  return query ? `/app/tasks?${query}` : "/app/tasks";
};
