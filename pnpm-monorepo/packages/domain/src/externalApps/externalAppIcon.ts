/**
 * The icons that an external app can have. The web app maps each one to an
 * icon component. The database stores the values: never change a value.
 */
export enum ExternalAppIcon {
  Book = "book",
  Calculator = "calculator",
  Calendar = "calendar",
  Camera = "camera",
  Chart = "chart",
  Chat = "chat",
  Compass = "compass",
  Database = "database",
  Form = "form",
  Gamepad = "gamepad",
  Globe = "globe",
  Invoice = "invoice",
  Map = "map",
  People = "people",
  Progress = "progress",
  Rocket = "rocket",
  Shield = "shield",
  ShoppingBasket = "shopping_basket",
  Star = "star",
  Table = "table",
  Tools = "tools",
  Truck = "truck",
}

/** German, for the icon picker */
export const EXTERNAL_APP_ICON_LABELS: Readonly<
  Record<ExternalAppIcon, string>
> = {
  [ExternalAppIcon.Book]: "Buch",
  [ExternalAppIcon.Calculator]: "Taschenrechner",
  [ExternalAppIcon.Calendar]: "Kalender",
  [ExternalAppIcon.Camera]: "Kamera",
  [ExternalAppIcon.Chart]: "Diagramm",
  [ExternalAppIcon.Chat]: "Chat",
  [ExternalAppIcon.Compass]: "Kompass",
  [ExternalAppIcon.Database]: "Datenbank",
  [ExternalAppIcon.Form]: "Formular",
  [ExternalAppIcon.Gamepad]: "Gamepad",
  [ExternalAppIcon.Globe]: "Weltkugel",
  [ExternalAppIcon.Invoice]: "Rechnung",
  [ExternalAppIcon.Map]: "Karte",
  [ExternalAppIcon.People]: "Personen",
  [ExternalAppIcon.Progress]: "Fortschritt",
  [ExternalAppIcon.Rocket]: "Rakete",
  [ExternalAppIcon.Shield]: "Schild",
  [ExternalAppIcon.ShoppingBasket]: "Einkaufskorb",
  [ExternalAppIcon.Star]: "Stern",
  [ExternalAppIcon.Table]: "Tabelle",
  [ExternalAppIcon.Tools]: "Werkzeug",
  [ExternalAppIcon.Truck]: "Lkw",
};

export const DEFAULT_EXTERNAL_APP_ICON = ExternalAppIcon.Globe;

const EXTERNAL_APP_ICONS: readonly string[] = Object.values(ExternalAppIcon);

/** The default for a stored value that is not in the list any more */
export const parseExternalAppIcon = (value: string): ExternalAppIcon =>
  EXTERNAL_APP_ICONS.includes(value)
    ? (value as ExternalAppIcon)
    : DEFAULT_EXTERNAL_APP_ICON;
