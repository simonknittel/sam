import { DashboardTemplateId } from "@sam-monorepo/domain";

interface DashboardTemplateText {
  /** Also the first name of a dashboard from the template */
  readonly name: string;
  readonly description: string;
}

export const DASHBOARD_TEMPLATE_TEXTS: Readonly<
  Record<DashboardTemplateId, DashboardTemplateText>
> = {
  [DashboardTemplateId.Pilot]: {
    name: "Pilot",
    description: "Alles fürs Fliegen und eine Seite für unterwegs zu Fuß",
  },
  [DashboardTemplateId.Combat]: {
    name: "Kampf",
    description: "Waffen, Schilde und Warnungen auf einen Blick",
  },
  [DashboardTemplateId.OnFoot]: {
    name: "Zu Fuß",
    description: "Gesundheit, Umgebung und Emotes",
  },
  [DashboardTemplateId.Industry]: {
    name: "Bergbau und Bergung",
    description: "Je eine Seite für Flug, Bergbau und Bergung",
  },
  [DashboardTemplateId.Phone]: {
    name: "Handy",
    description: "Zwei schmale Seiten fürs Handy neben der Tastatur",
  },
  [DashboardTemplateId.Empty]: {
    name: "Leeres Dashboard",
    description: "Stell dir alles selbst zusammen",
  },
};
