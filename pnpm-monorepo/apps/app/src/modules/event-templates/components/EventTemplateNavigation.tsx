import { SubNavigation } from "@/modules/common/components/SubNavigation";
import {
  getLineupPath,
  toTemplateContainer,
} from "@/modules/events/utils/eventContainer";
import { getBriefingPath } from "@sam-monorepo/domain";
import clsx from "clsx";
import { FaBook, FaHome, FaShareAlt } from "react-icons/fa";
import { MdWorkspaces } from "react-icons/md";
import { getEventTemplatePath } from "../utils/eventTemplateConstraints";

interface Props {
  readonly className?: string;
  readonly templateId: string;
  /** The roles that may use the template, or the transfer of the owner */
  readonly showsSharing: boolean;
}

export const EventTemplateNavigation = ({
  className,
  templateId,
  showsSharing,
}: Props) => {
  const container = toTemplateContainer(templateId);

  const pages = [
    {
      name: "Stammdaten",
      icon: <FaHome />,
      path: getEventTemplatePath(templateId),
    },
    {
      name: "Aufstellung",
      icon: <MdWorkspaces />,
      path: getLineupPath(container),
    },
    {
      name: "Briefing",
      icon: <FaBook />,
      path: getBriefingPath(container),
      matchesSubpaths: true,
    },
    ...(showsSharing
      ? [
          {
            name: "Freigabe",
            icon: <FaShareAlt />,
            path: `${getEventTemplatePath(templateId)}/sharing`,
          },
        ]
      : []),
  ];

  return (
    <SubNavigation
      pages={pages}
      className={clsx("flex flex-wrap", className)}
    />
  );
};
