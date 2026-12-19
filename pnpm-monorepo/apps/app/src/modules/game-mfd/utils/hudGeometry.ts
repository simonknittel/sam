interface Circle {
  readonly centerX: number;
  readonly centerY: number;
  readonly radius: number;
}

const FULL_TURN_DEGREES = 360;

/** 0 degrees is the top, and the angle grows clockwise */
export const getPointOnCircle = (
  { centerX, centerY, radius }: Circle,
  degrees: number,
) => {
  const radians = (degrees * Math.PI) / (FULL_TURN_DEGREES / 2);

  return {
    x: roundCoordinate(centerX + radius * Math.sin(radians)),
    y: roundCoordinate(centerY - radius * Math.cos(radians)),
  };
};

/** The `d` attribute of an SVG path along a circle */
export const getArcPath = (
  circle: Circle,
  startDegrees: number,
  endDegrees: number,
) => {
  const start = getPointOnCircle(circle, startDegrees);
  const end = getPointOnCircle(circle, endDegrees);
  const isLarge =
    Math.abs(endDegrees - startDegrees) > FULL_TURN_DEGREES / 2 ? 1 : 0;
  const isClockwise = endDegrees > startDegrees ? 1 : 0;

  return `M${start.x} ${start.y}A${circle.radius} ${circle.radius} 0 ${isLarge} ${isClockwise} ${end.x} ${end.y}`;
};

/**
 * The server and the browser must give the same text. The last digits of
 * `Math.sin()` differ between JavaScript engines.
 */
const roundCoordinate = (value: number) => Math.round(value * 100) / 100;

export const clampPercent = (percent: number | null) =>
  Math.min(Math.max(percent ?? 0, 0), 100);
