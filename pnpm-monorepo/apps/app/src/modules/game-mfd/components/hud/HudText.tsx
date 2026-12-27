import { NO_VALUE_TEXT } from "@/modules/game-mfd/utils/formatHudNumber";
import clsx from "clsx";
import styles from "./hud.module.css";
import { getTextFontSize } from "./hudTextSize";

/** The browser breaks a line only at a space or a dash */
const allowBreaks = (text: string) => text.replaceAll("_", "_\u200B");

interface Props {
  /** Null: the game does not give the value */
  readonly text: string | null;
  readonly className?: string;
}

/**
 * A text of the game, for example the name of a ship. It fills its place, and
 * a long text gets smaller and more lines, so that it fits.
 */
export const HudText = ({ text, className }: Props) => {
  const shownText = text ?? NO_VALUE_TEXT;

  return (
    <span className={clsx(styles.text, className)} title={text ?? undefined}>
      <span
        className="line-clamp-8"
        style={{ fontSize: getTextFontSize(shownText) }}
      >
        {allowBreaks(shownText)}
      </span>
    </span>
  );
};
