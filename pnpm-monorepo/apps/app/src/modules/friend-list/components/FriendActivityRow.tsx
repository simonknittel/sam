import type { IconType } from "react-icons";

interface Props {
  readonly icon: IconType;
  /** The icon replaces it on the screen */
  readonly label: string;
  readonly value: string;
  /** Muted, after the value */
  readonly details?: string;
}

export const FriendActivityRow = ({
  icon: Icon,
  label,
  value,
  details,
}: Props) => (
  <li className="flex items-center gap-2">
    <Icon className="shrink-0 text-white/40" aria-hidden />

    <span
      className="min-w-0 flex-1 truncate"
      title={`${label}: ${[value, details].filter(Boolean).join(", ")}`}
    >
      <span className="sr-only">{label}: </span>
      {value}
      {details && <span className="text-white/40"> {details}</span>}
    </span>
  </li>
);
