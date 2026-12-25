/**
 * The condition of a query that finds the rows that match one of the
 * conditions, and no row without a condition. Use it for each list of
 * conditions that can be empty: Prisma ignores an empty `OR` inside an `AND`
 * or an `OR`, and then the query finds all rows.
 */
export const matchesAny = <Where extends object>(
  conditions: readonly Where[],
): { OR: Where[] } | { id: { in: string[] } } =>
  conditions.length > 0 ? { OR: [...conditions] } : { id: { in: [] } };
