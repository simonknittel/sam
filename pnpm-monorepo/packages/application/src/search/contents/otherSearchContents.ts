import { AppId, SearchContentType } from "@sam-monorepo/domain";
import {
  listReadableFlows,
  loadFlowContext,
} from "../../career/flowContext.js";
import { canSearchShipVariants } from "../../fleet/searchShipVariants.js";
import { canViewVariantPages } from "../../fleet/variantPageAccess.js";
import {
  buildVisibleGameMfdDashboardsWhere,
  toGameMfdDashboardViewer,
} from "../../gameMfd/gameMfdDashboardAccess.js";
import { canUseRemoteControlProgram } from "../../remoteControlProgram/index.js";
import { loadVisibleRoleIds } from "../../roles/roleVisibility.js";
import {
  toIds,
  type SearchContentDefinition,
} from "../searchContentDefinition.js";

export const ROLE_SEARCH_CONTENT: SearchContentDefinition = {
  type: SearchContentType.Role,
  appId: AppId.Iam,
  hasMeaning: false,
  isAllOrNothing: false,
  canOpenPages: (actor) => actor.authorize("role", "manage"),
  loadContents: async ({ prisma }) => {
    const roles = await prisma.role.findMany({
      select: { id: true, name: true, description: true },
    });

    return roles.map((role) => ({
      id: role.id,
      title: role.name,
      keywords: [],
      tags: [],
      body: role.description ?? "",
      context: null,
      date: null,
      path: `/app/roles/${role.id}`,
      isCurrent: true,
    }));
  },
  /** The role administration shows all roles, also without `otherRole;read` */
  loadVisibleIds: async (context, actor) =>
    actor.authorize("role", "manage")
      ? toIds(await context.prisma.role.findMany({ select: { id: true } }))
      : loadVisibleRoleIds(context, actor),
};

export const SHIP_VARIANT_SEARCH_CONTENT: SearchContentDefinition = {
  type: SearchContentType.ShipVariant,
  appId: AppId.Fleet,
  hasMeaning: false,
  isAllOrNothing: true,
  canOpenPages: canViewVariantPages,
  loadContents: async ({ prisma }) => {
    const variants = await prisma.variant.findMany({
      select: {
        id: true,
        name: true,
        series: {
          select: { name: true, manufacturer: { select: { name: true } } },
        },
      },
    });

    return variants.map((variant) => ({
      id: variant.id,
      title: variant.name,
      keywords: [variant.series.name, variant.series.manufacturer.name],
      tags: [],
      body: "",
      context: variant.series.manufacturer.name,
      date: null,
      path: `/app/fleet/variant/${variant.id}`,
      isCurrent: true,
    }));
  },
  loadVisibleIds: async ({ prisma }, actor) =>
    canSearchShipVariants(actor) || canViewVariantPages(actor)
      ? toIds(await prisma.variant.findMany({ select: { id: true } }))
      : [],
};

export const CAREER_FLOW_SEARCH_CONTENT: SearchContentDefinition = {
  type: SearchContentType.CareerFlow,
  appId: AppId.Career,
  hasMeaning: false,
  isAllOrNothing: false,
  canOpenPages: () => true,
  loadContents: async ({ prisma }) => {
    const flows = await prisma.flow.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true, slug: true },
    });

    return flows.map((flow) => ({
      id: flow.id,
      title: flow.name,
      keywords: [],
      tags: [],
      body: "",
      context: null,
      date: null,
      path: `/app/career/${flow.slug}`,
      isCurrent: true,
    }));
  },
  loadVisibleIds: async (context, actor) =>
    toIds(listReadableFlows(await loadFlowContext(context, actor))),
};

export const GAME_MFD_DASHBOARD_SEARCH_CONTENT: SearchContentDefinition = {
  type: SearchContentType.GameMfdDashboard,
  appId: AppId.GameMfd,
  hasMeaning: false,
  isAllOrNothing: false,
  canOpenPages: () => true,
  loadContents: async ({ prisma }) => {
    const dashboards = await prisma.gameMfdDashboard.findMany({
      where: { deletedAt: null },
      select: { id: true, name: true },
    });

    return dashboards.map((dashboard) => ({
      id: dashboard.id,
      title: dashboard.name,
      keywords: [],
      tags: [],
      body: "",
      context: null,
      date: null,
      path: `/app/game-mfd/${dashboard.id}`,
      isCurrent: true,
    }));
  },
  /**
   * The admin mode does not give the dashboards that other citizens did not
   * share: the app does not open them for an admin
   */
  loadVisibleIds: async (context, actor) => {
    if (
      !canUseRemoteControlProgram(actor) ||
      (await context.isRemoteControlProgramTurnedOff())
    )
      return [];

    return toIds(
      await context.prisma.gameMfdDashboard.findMany({
        where: buildVisibleGameMfdDashboardsWhere(
          toGameMfdDashboardViewer(actor),
        ),
        select: { id: true },
      }),
    );
  },
};
