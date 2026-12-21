"use server";

import { createUseCaseAction } from "@/modules/application";
import { markAllChangelogEntriesAsRead as markAllChangelogEntriesAsReadUseCase } from "@sam-monorepo/application";

export const markAllChangelogEntriesAsRead = createUseCaseAction({
  name: "markAllChangelogEntriesAsRead",
  useCase: markAllChangelogEntriesAsReadUseCase,
  // The entries lost their "new" state in the list and in the dot badges
  refresh: (output) => output.new_count > 0,
  success: () => "Alle als gelesen markiert",
});
