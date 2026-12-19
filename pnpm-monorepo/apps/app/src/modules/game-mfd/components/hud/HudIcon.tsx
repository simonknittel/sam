import { type HudIconName } from "@/modules/game-mfd/utils/hudIcons";
import type { StaticImageData } from "next/image";
import hudIcons from "../../assets/hud-icons/hudIcons.svg";

interface Props {
  readonly name: HudIconName;
  readonly className?: string;
}

/** An icon of the game in the color of the text */
export const HudIcon = ({ name, className }: Props) => (
  <svg className={className} aria-hidden>
    <use href={`${(hudIcons as StaticImageData).src}#${name}`} />
  </svg>
);
