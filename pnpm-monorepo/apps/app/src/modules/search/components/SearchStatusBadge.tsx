import { SearchContentStatus } from "@sam-monorepo/domain";
import clsx from "clsx";
import type { ReactElement } from "react";
import { BsExclamationOctagonFill } from "react-icons/bs";
import { FaCheckSquare, FaHistory, FaInfoCircle } from "react-icons/fa";

interface StatusDisplay {
  readonly label: string;
  readonly icon: ReactElement;
  readonly className: string;
}

/** The colours and icons agree with the status badges of the task list */
const STATUS_DISPLAYS: Readonly<Record<SearchContentStatus, StatusDisplay>> = {
  [SearchContentStatus.Past]: {
    label: "Vergangen",
    icon: <FaHistory />,
    className: "text-neutral-300",
  },
  [SearchContentStatus.Completed]: {
    label: "Erfüllt",
    icon: <FaCheckSquare />,
    className: "text-green-500",
  },
  [SearchContentStatus.Cancelled]: {
    label: "Abgebrochen",
    icon: <FaInfoCircle />,
    className: "text-blue-500",
  },
  [SearchContentStatus.Expired]: {
    label: "Abgelaufen",
    icon: <BsExclamationOctagonFill />,
    className: "text-red-500",
  },
};

interface Props {
  readonly status: SearchContentStatus;
}

export const SearchStatusBadge = ({ status }: Props) => {
  const { label, icon, className } = STATUS_DISPLAYS[status];

  return (
    <span
      className={clsx(
        "flex flex-none items-center gap-1 rounded-secondary bg-neutral-700/50 px-1.5 py-0.5 text-xs",
        className,
      )}
    >
      <span className="text-[0.625rem]">{icon}</span>
      {label}
    </span>
  );
};
