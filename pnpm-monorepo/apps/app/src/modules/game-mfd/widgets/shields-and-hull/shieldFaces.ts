export interface ShieldFace {
  readonly name: string;
  readonly startDegrees: number;
  readonly endDegrees: number;
  /** The place of the number in the drawing of 400 x 400 */
  readonly textX: number;
  readonly textY: number;
}

const FRONT_TEXT = { textX: 200, textY: 70 } as const;
const BACK_TEXT = { textX: 200, textY: 346 } as const;

const BUBBLE: readonly ShieldFace[] = [
  { name: "all", startDegrees: -176, endDegrees: 176, ...FRONT_TEXT },
];

const FRONT_AND_BACK: readonly ShieldFace[] = [
  { name: "front", startDegrees: -84, endDegrees: 84, ...FRONT_TEXT },
  { name: "back", startDegrees: 96, endDegrees: 264, ...BACK_TEXT },
];

/** In the order of the game (see `vehicle.shields.faces`) */
const FOUR_SIDES: readonly ShieldFace[] = [
  { name: "front", startDegrees: -38, endDegrees: 38, ...FRONT_TEXT },
  { name: "back", startDegrees: 142, endDegrees: 218, ...BACK_TEXT },
  { name: "left", startDegrees: 232, endDegrees: 308, textX: 84, textY: 208 },
  { name: "right", startDegrees: 52, endDegrees: 128, textX: 316, textY: 208 },
];

/**
 * The arcs of the shield faces. The shields of a ship have 1, 2 or 4 faces.
 * Another number has no known sides, thus one arc shows the total.
 */
export const getShieldFaces = (faceCount: number): readonly ShieldFace[] => {
  switch (faceCount) {
    case 2:
      return FRONT_AND_BACK;
    case 4:
      return FOUR_SIDES;
    default:
      return BUBBLE;
  }
};
