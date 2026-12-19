import { useEffect, useRef, useState } from "react";

/**
 * A little less than the time between two updates of the live data (the relay
 * sends one each 2 seconds). The class `animated` of the HUD has the same time.
 */
const ANIMATION_MILLISECONDS = 1_900;

interface Options {
  /** The component renders only when the rounded value changes */
  readonly fractionDigits: number;
  /** For a circular value, for example 360 for a heading: the short way */
  readonly period?: number;
}

/**
 * The value moves to each new target instead of a jump. It jumps from and to
 * an unknown value, and when the user prefers reduced motion. Use it only in
 * a small component: it renders many times in each animation.
 */
export const useAnimatedNumber = (
  target: number | null,
  { fractionDigits, period }: Options,
) => {
  const [value, setValue] = useState(() => round(target, fractionDigits));
  const currentValue = useRef(target);

  useEffect(() => {
    const start = currentValue.current;
    const startTime = performance.now();
    const isJump =
      target === null ||
      start === null ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const step = (time: number) => {
      const progress = isJump
        ? 1
        : Math.min(Math.max((time - startTime) / ANIMATION_MILLISECONDS, 0), 1);
      const nextValue =
        progress === 1 || start === null || target === null
          ? target
          : start + getDistance(start, target, period) * progress;

      currentValue.current = nextValue;
      setValue(round(nextValue, fractionDigits));
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    let frame = requestAnimationFrame(step);

    return () => cancelAnimationFrame(frame);
  }, [target, fractionDigits, period]);

  return value;
};

const round = (value: number | null, fractionDigits: number) => {
  if (value === null) return null;

  const factor = 10 ** fractionDigits;
  return Math.round(value * factor) / factor;
};

const getDistance = (start: number, target: number, period?: number) => {
  if (period === undefined) return target - start;

  const half = period / 2;
  return ((((target - start + half) % period) + period) % period) - half;
};
