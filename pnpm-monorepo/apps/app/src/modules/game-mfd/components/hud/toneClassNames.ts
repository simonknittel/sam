import { HudTone } from "@/modules/game-mfd/utils/hudTones";
import styles from "./hud.module.css";

/** Sets `--tone` for shapes and `--tone-ink` for texts */
export const TONE_CLASS_NAMES: Readonly<Record<HudTone, string>> = {
  [HudTone.Accent]: styles.toneAccent,
  [HudTone.Safe]: styles.toneSafe,
  [HudTone.Caution]: styles.toneCaution,
  [HudTone.Alert]: styles.toneAlert,
  [HudTone.Warning]: styles.toneWarning,
};
