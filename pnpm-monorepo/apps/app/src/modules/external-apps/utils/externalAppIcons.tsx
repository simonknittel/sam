import { ExternalAppIcon } from "@sam-monorepo/domain";
import type { IconType } from "react-icons";
import { AiOutlineForm } from "react-icons/ai";
import {
  FaBook,
  FaCalculator,
  FaCalendarAlt,
  FaCamera,
  FaChartLine,
  FaComments,
  FaCompass,
  FaDatabase,
  FaGamepad,
  FaGlobe,
  FaMap,
  FaRocket,
  FaShieldAlt,
  FaShoppingBasket,
  FaStar,
  FaTable,
  FaTools,
  FaTruck,
  FaUsers,
} from "react-icons/fa";
import { FaBarsProgress, FaFileInvoiceDollar } from "react-icons/fa6";

const EXTERNAL_APP_ICON_COMPONENTS: Readonly<
  Record<ExternalAppIcon, IconType>
> = {
  [ExternalAppIcon.Book]: FaBook,
  [ExternalAppIcon.Calculator]: FaCalculator,
  [ExternalAppIcon.Calendar]: FaCalendarAlt,
  [ExternalAppIcon.Camera]: FaCamera,
  [ExternalAppIcon.Chart]: FaChartLine,
  [ExternalAppIcon.Chat]: FaComments,
  [ExternalAppIcon.Compass]: FaCompass,
  [ExternalAppIcon.Database]: FaDatabase,
  [ExternalAppIcon.Form]: AiOutlineForm,
  [ExternalAppIcon.Gamepad]: FaGamepad,
  [ExternalAppIcon.Globe]: FaGlobe,
  [ExternalAppIcon.Invoice]: FaFileInvoiceDollar,
  [ExternalAppIcon.Map]: FaMap,
  [ExternalAppIcon.People]: FaUsers,
  [ExternalAppIcon.Progress]: FaBarsProgress,
  [ExternalAppIcon.Rocket]: FaRocket,
  [ExternalAppIcon.Shield]: FaShieldAlt,
  [ExternalAppIcon.ShoppingBasket]: FaShoppingBasket,
  [ExternalAppIcon.Star]: FaStar,
  [ExternalAppIcon.Table]: FaTable,
  [ExternalAppIcon.Tools]: FaTools,
  [ExternalAppIcon.Truck]: FaTruck,
};

export const renderExternalAppIcon = (icon: ExternalAppIcon) => {
  const Icon = EXTERNAL_APP_ICON_COMPONENTS[icon];

  return <Icon />;
};
