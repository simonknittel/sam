import { HudIconName } from "@/modules/game-mfd/utils/hudIcons";
import styles from "./hud.module.css";
import { HudIcon } from "./HudIcon";

interface Props {
  readonly label: string;
  readonly icon?: HudIconName;
  /** For example "OPEN" */
  readonly stateText: string;
}

/** A control with the setting "display only": the state as a text, and a lock */
export const HudReadout = ({ label, icon, stateText }: Props) => (
  <div className={styles.display} title={`${label}: ${stateText}`}>
    <div className="-m-1.5 flex min-h-0 flex-1 flex-col items-center justify-center gap-1 text-(--hud-dim)">
      {icon && <HudIcon name={icon} className="size-7 shrink-0" />}
      <span className="max-w-full truncate text-xs font-medium [font-stretch:88%]">
        {label}
      </span>
      <span className="text-sm text-(--hud-ink)">{stateText}</span>
    </div>

    <HudIcon
      name={HudIconName.DoorLocked}
      className="absolute top-1.5 right-1.5 size-4 text-(--hud-dim)"
    />
  </div>
);
