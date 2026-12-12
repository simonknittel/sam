import { PermissionTab } from "@sam-monorepo/domain";
import type { IconType } from "react-icons";
import { FaBookOpen, FaCalendarDay, FaCog, FaPiggyBank } from "react-icons/fa";
import { FaScaleBalanced, FaTowerBroadcast } from "react-icons/fa6";
import { IoDocuments } from "react-icons/io5";
import { MdTaskAlt, MdWorkspaces } from "react-icons/md";
import { RiSpyFill } from "react-icons/ri";

export const PERMISSION_TAB_ICONS: Readonly<Record<PermissionTab, IconType>> = {
  [PermissionTab.Citizen]: RiSpyFill,
  [PermissionTab.Documents]: IoDocuments,
  [PermissionTab.Events]: FaCalendarDay,
  [PermissionTab.Fleet]: MdWorkspaces,
  [PermissionTab.Organizations]: RiSpyFill,
  [PermissionTab.RemoteControlProgram]: FaTowerBroadcast,
  [PermissionTab.Silc]: FaPiggyBank,
  [PermissionTab.PenaltyPoints]: FaScaleBalanced,
  [PermissionTab.Tasks]: MdTaskAlt,
  [PermissionTab.Wiki]: FaBookOpen,
  [PermissionTab.Other]: FaCog,
};
