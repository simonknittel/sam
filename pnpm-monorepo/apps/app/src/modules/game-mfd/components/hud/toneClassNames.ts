import { HudTone } from "@/modules/game-mfd/utils/hudTones";
import styles from "./hud.module.css";

/** Sets `--tone` for shapes and `--tone-ink` for texts */
export const TONE_CLASS_NAMES: Readonly<Record<HudTone, string>> = {
  [HudTone.Accent]: styles.toneAccent,
  [HudTone.Caution]: styles.toneCaution,
  [HudTone.Warning]: styles.toneWarning,
};
