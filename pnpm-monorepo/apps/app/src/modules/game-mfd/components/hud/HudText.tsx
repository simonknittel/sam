import { NO_VALUE_TEXT } from "@/modules/game-mfd/utils/formatHudNumber";
import clsx from "clsx";
import styles from "./hud.module.css";

interface Props {
  /** Null: the game does not give the value */
  readonly text: string | null;
  readonly className?: string;
}

/**
 * The number of characters of the longer line, with the best break into two
 * lines. For example 11 for "Mercury / Star Runner".
 */
const getLineLength = (text: string) => {
  const words = text.split(" ");
  const breaks = words
    .slice(1)
    .map((_, index) =>
      Math.max(
        words.slice(0, index + 1).join(" ").length,
        words.slice(index + 1).join(" ").length,
      ),
    );

  return Math.min(text.length, ...breaks);
};

/**
 * A text of the game, for example the name of a ship. It fills its place, and
 * a long text gets smaller, so that it fits into two lines.
 */
export const HudText = ({ text, className }: Props) => {
  const shownText = text ?? NO_VALUE_TEXT;
  const variables: Readonly<Record<`--hud-${string}`, number>> = {
    "--hud-line-length": getLineLength(shownText),
  };

  return (
    <span
      className={clsx(styles.text, className)}
      style={variables}
      title={text ?? undefined}
    >
      <span className="line-clamp-2">{shownText}</span>
    </span>
  );
};
