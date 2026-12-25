/** The browser sends the duration back with the record of the finished search */
export const withDuration = async <Result extends object>(
  search: () => Promise<Result>,
) => {
  const startedAt = performance.now();
  const result = await search();

  return { ...result, durationMilliseconds: performance.now() - startedAt };
};
