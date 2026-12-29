import {
  cursorSchema,
  PaginationErrorMessage,
  ValidationError,
} from "@sam-monorepo/api-contract";

/**
 * Reads one page of a list of the API service. The cursor in the URL of a page
 * goes stale when its item disappears, and the user can change it. Then the
 * function reads the list without the cursor, which gives the page at the start
 * of the direction.
 */
export const withKnownCursor = async <Page>(
  cursor: string | null,
  readPage: (cursor: string | undefined) => Promise<Page>,
): Promise<Page> => {
  if (!cursorSchema.safeParse(cursor).success || cursor === null)
    return readPage(undefined);

  try {
    return await readPage(cursor);
  } catch (error) {
    if (
      error instanceof ValidationError &&
      error.message === PaginationErrorMessage.UnknownCursor.toString()
    )
      return readPage(undefined);

    throw error;
  }
};
