import { useEffect, useRef, useState } from "react";
import { roundHudNumber } from "../utils/formatHudNumber";
import { getPositionOfMovement } from "../utils/hudMotion";

/**
 * Shorter than the time between two updates of the live data, thus a movement
 * does not delay a value. The class `animated` of the HUD has the same time.
 */
const MOVEMENT_MILLISECONDS = 100;

/** A smaller change is not visible on a scale, thus it starts no movement */
const FRACTION_DIGITS = 1;

/**
 * The position of a scale: it moves from its current position to each new
 * target. It jumps from and to an unknown value, and when the user prefers
 * reduced motion. Show the value itself as the number, because the position is
 * late. `period`: for a circular value, for example 360 for a heading.
 *
 * Use it only in a small component: it renders in each frame of a movement.
 */
export const useAnimatedNumber = (value: number | null, period?: number) => {
  const target = value === null ? null : roundHudNumber(value, FRACTION_DIGITS);
  const [position, setPosition] = useState(target);
  const currentPosition = useRef(target);

  useEffect(() => {
    const start = currentPosition.current;
    if (start === target) return;

    const startTime = performance.now();
    const isJump =
      target === null ||
      start === null ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const step = (time: number) => {
      const progress = isJump
        ? 1
        : Math.min(Math.max((time - startTime) / MOVEMENT_MILLISECONDS, 0), 1);
      const nextPosition = isJump
        ? target
        : getPositionOfMovement(start, target, progress, period);

      currentPosition.current = nextPosition;
      setPosition(nextPosition);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    let frame = requestAnimationFrame(step);

    return () => cancelAnimationFrame(frame);
  }, [target, period]);

  return position;
};
