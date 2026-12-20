/**
 * The way from the start to the target. With a period, for example 360 for a
 * heading, it is the short way: from 350 to 10, it is 20 and not -340.
 */
const getDistance = (start: number, target: number, period?: number) => {
  if (period === undefined) return target - start;

  const half = period / 2;
  return ((((target - start + half) % period) + period) % period) - half;
};

/**
 * The position of a movement. `progress` goes from 0 to 1. With a period, the
 * position can be outside of it until the end, for example 365.
 */
export const getPositionOfMovement = (
  start: number,
  target: number,
  progress: number,
  period?: number,
) =>
  progress >= 1
    ? target
    : start + getDistance(start, target, period) * progress;
