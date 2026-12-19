import {
  AuditEventType,
  createDashboardTemplateDocument,
  DashboardTemplateId,
  DEFAULT_DASHBOARD_ACCENT_COLOR,
  DEFAULT_DASHBOARD_SPACING,
  type DashboardDocument,
} from "@sam-monorepo/domain";
import * as z from "zod";
import type { Actor } from "../actor.js";
import type { ApplicationContext } from "../context.js";
import { withSpan } from "../withSpan.js";
import { requireGameMfdUse } from "./gameMfdDashboardAccess.js";
import {
  gameMfdDashboardConfigurationInputSchema,
  toSavedDashboardDocument,
} from "./gameMfdDashboardConfiguration.js";
import {
  createOwnedGameMfdDashboard,
  type SavedGameMfdDashboard,
} from "./ownedGameMfdDashboards.js";

const { accent_color, spacing, document } =
  gameMfdDashboardConfigurationInputSchema.shape;

const TEMPLATE_OR_DOCUMENT = "Give exactly one of template_id and document";

export const createGameMfdDashboardInputSchema =
  gameMfdDashboardConfigurationInputSchema
    .extend({
      accent_color: accent_color.default(DEFAULT_DASHBOARD_ACCENT_COLOR),
      spacing: spacing.default(DEFAULT_DASHBOARD_SPACING),
      template_id: z
        .enum(DashboardTemplateId)
        .optional()
        .describe("A template instead of a document."),
      document: document.optional(),
    })
    .refine(
      (input) =>
        (input.template_id === undefined) !== (input.document === undefined),
      TEMPLATE_OR_DOCUMENT,
    );

export type CreateGameMfdDashboardInput = z.output<
  typeof createGameMfdDashboardInputSchema
>;

const createDocument = ({
  template_id,
  document,
}: CreateGameMfdDashboardInput): DashboardDocument => {
  if (document) return toSavedDashboardDocument(document, null);
  // The schema needs one of both
  if (!template_id) throw new Error(TEMPLATE_OR_DOCUMENT);

  return createDashboardTemplateDocument(template_id);
};

/**
 * Each user of the app can create dashboards, from a template or with an own
 * document. The creator is the owner.
 *
 * @throws ForbiddenError the errors of `requireGameMfdUse()`
 * @throws ConflictError with the maximum number of own dashboards
 * @throws ValidationError with a widget that is not allowed
 */
export const createGameMfdDashboard = (
  context: ApplicationContext,
  actor: Actor,
  input: CreateGameMfdDashboardInput,
): Promise<SavedGameMfdDashboard> =>
  withSpan(context, "createGameMfdDashboard", async () => {
    const citizen = await requireGameMfdUse(context, actor);

    const dashboard = await createOwnedGameMfdDashboard(
      context,
      citizen.id,
      input.name,
      {
        accentColor: input.accent_color,
        spacing: input.spacing,
        document: createDocument(input),
      },
    );

    await context.audit.create([
      {
        type: AuditEventType.GAME_MFD_DASHBOARD_CREATED,
        data: { dashboardId: dashboard.id, name: dashboard.name },
        createdById: actor.userId,
      },
    ]);

    return dashboard;
  });
