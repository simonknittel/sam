"use client";

import dynamic from "next/dynamic";
import type { CreateFormProps } from "./types";

/**
 * The forms of `INTEGRATED_APPS` load only when their modal opens. The server
 * gives them to the browser as props: only the export of a client module can
 * cross that boundary, thus the forms are here and not in the manifest.
 */

export const CreateCitizenForm = dynamic<CreateFormProps>(() =>
  import("@/modules/citizen/components/CreateCitizen/CreateCitizenForm").then(
    (mod) => mod.CreateCitizenForm,
  ),
);

export const CreateOrganizationForm = dynamic<CreateFormProps>(() =>
  import("@/modules/spynet/components/CreateOrganization/CreateOrganizationForm").then(
    (mod) => mod.CreateOrganizationForm,
  ),
);

export const CreateRoleForm = dynamic<CreateFormProps>(() =>
  import("@/modules/roles/components/CreateRole/CreateRoleForm").then(
    (mod) => mod.CreateRoleForm,
  ),
);

export const CreatePenaltyEntryForm = dynamic<CreateFormProps>(() =>
  import("@/modules/penalty-points/components/CreatePenaltyEntry/CreatePenaltyEntryForm").then(
    (mod) => mod.CreatePenaltyEntryForm,
  ),
);

export const CreateTaskForm = dynamic<CreateFormProps>(() =>
  import("@/modules/tasks/components/CreateTask/CreateTaskForm").then(
    (mod) => mod.CreateTaskForm,
  ),
);

export const CreateEventForm = dynamic<CreateFormProps>(() =>
  import("@/modules/events/components/CreateEvent/CreateEventForm").then(
    (mod) => mod.CreateEventForm,
  ),
);

export const CreateProfitDistributionCycleForm = dynamic<CreateFormProps>(() =>
  import("@/modules/profit-distribution/components/CreateProfitDistributionCycleForm").then(
    (mod) => mod.CreateProfitDistributionCycleForm,
  ),
);

export const CreateSilcTransactionForm = dynamic<CreateFormProps>(() =>
  import("@/modules/silc/components/CreateSilcTransactionForm").then(
    (mod) => mod.CreateSilcTransactionForm,
  ),
);

export const CreateWikiPageGlobalForm = dynamic<CreateFormProps>(() =>
  import("@/modules/wiki/components/CreateWikiPageGlobalForm").then(
    (mod) => mod.CreateWikiPageGlobalForm,
  ),
);

export const CreateFlowForm = dynamic<CreateFormProps>(() =>
  import("@/modules/career/components/CreateFlowForm").then(
    (mod) => mod.CreateFlowForm,
  ),
);

export const CreateEventTemplateForm = dynamic<CreateFormProps>(() =>
  import("@/modules/event-templates/components/CreateEventTemplateForm").then(
    (mod) => mod.CreateEventTemplateForm,
  ),
);

export const CreateGameMfdDashboardForm = dynamic<CreateFormProps>(() =>
  import("@/modules/game-mfd/components/create/CreateDashboardForm").then(
    (mod) => mod.CreateDashboardForm,
  ),
);

export const CreateManualNotificationForm = dynamic<CreateFormProps>(() =>
  import("@/modules/manual-notifications/components/CreateManualNotification/CreateManualNotificationForm").then(
    (mod) => mod.CreateManualNotificationForm,
  ),
);

export const CreateShipForm = dynamic<CreateFormProps>(() =>
  import("@/modules/fleet/components/CreateShipForm").then(
    (mod) => mod.CreateShipForm,
  ),
);
