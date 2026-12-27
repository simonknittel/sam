import * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import {
  cursorSchema,
  pageLimitSchema,
  paginateByCursor,
} from "../pagination.js";
import { withSpan } from "../withSpan.js";
import {
  resolveExternalAppPermissions,
  toExternalAppViewer,
} from "./externalAppAccess.js";
import {
  toExternalAppOutput,
  type ExternalAppOutput,
} from "./externalAppOutput.js";
import { EXTERNAL_APP_SELECT } from "./externalAppRows.js";

export const listExternalAppsInputSchema = z.object({
  limit: pageLimitSchema,
  cursor: cursorSchema.optional(),
});

export type ListExternalAppsInput = z.output<
  typeof listExternalAppsInputSchema
>;

export interface ListExternalAppsOutput {
  readonly external_apps: ExternalAppOutput[];
  readonly next_cursor: string | null;
}

/** The apps that the actor can open or change, sorted by name */
export const listExternalApps = (
  context: ApplicationContext,
  actor: Actor,
  input: ListExternalAppsInput,
): Promise<ListExternalAppsOutput> =>
  withSpan(context, "listExternalApps", async () => {
    const viewer = toExternalAppViewer(actor);
    const apps = await context.prisma.externalApp.findMany({
      select: EXTERNAL_APP_SELECT,
      orderBy: { name: "asc" },
    });

    const page = paginateByCursor(
      apps.filter((app) => {
        const { canOpen, canEdit } = resolveExternalAppPermissions(app, viewer);
        return canOpen || canEdit;
      }),
      {
        cursor: input.cursor,
        pageSize: input.limit,
        getCursor: ({ id }) => id,
      },
    );

    return {
      external_apps: page.items.map((app) =>
        toExternalAppOutput(context, actor, app),
      ),
      next_cursor: page.nextCursor,
    };
  });
