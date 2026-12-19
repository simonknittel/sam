import { FaUserGroup } from "react-icons/fa6";

interface Props {
  /** The label of the trigger also tells it */
  readonly activeCount: number;
}

/** The icon of the trigger with the number of the active citizens, including the viewer */
export const FriendListIcon = ({ activeCount }: Props) => (
  <span className="relative flex" aria-hidden>
    <FaUserGroup />

    {activeCount > 0 && (
      <span className="absolute -top-2 -right-2.5 h-4 min-w-4 rounded-full bg-green-500 px-1 text-center text-[0.625rem] leading-4 font-bold text-black tabular-nums">
        {activeCount}
      </span>
    )}
  </span>
);
