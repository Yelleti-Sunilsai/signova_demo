export type HandShape =
  | "open"
  | "fist"
  | "point"
  | "thumbsUp"
  | "flat"
  | "cup"
  | "peace";

export interface ArmPose {
  /** Normalized shoulder-to-hand target relative to torso center: x in [-1.2, 1.2], y in [-1.1, 0.8], z in [-0.6, 0.6] */
  x: number;
  y: number;
  z: number;
  /** Wrist rotation in radians */
  roll: number;
  shape: HandShape;
}

export interface AvatarKeyframe {
  /** Normalized time in [0, 1] */
  t: number;
  left: ArmPose;
  right: ArmPose;
  /** Subtle head nod/tilt in radians */
  headTilt?: number;
  headNod?: number;
}

export interface SignAnimationSpec {
  durationMs: number;
  description: string;
  keyframes: AvatarKeyframe[];
}

const REST_LEFT: ArmPose = { x: -0.44, y: 0.56, z: 0.02, roll: 0, shape: "open" };
const REST_RIGHT: ArmPose = { x: 0.44, y: 0.56, z: 0.02, roll: 0, shape: "open" };

const SIGN_PRESETS: Record<string, SignAnimationSpec> = {
  hello: {
    durationMs: 2200,
    description: "Raise your right open hand near your forehead/temple and wave outward.",
    keyframes: [
      { t: 0, left: REST_LEFT, right: REST_RIGHT, headNod: 0 },
      {
        t: 0.28,
        left: REST_LEFT,
        right: { x: 0.42, y: -0.48, z: 0.18, roll: -0.2, shape: "open" },
        headTilt: 0.06,
      },
      {
        t: 0.5,
        left: REST_LEFT,
        right: { x: 0.64, y: -0.54, z: 0.24, roll: 0.25, shape: "open" },
        headTilt: 0.08,
      },
      {
        t: 0.72,
        left: REST_LEFT,
        right: { x: 0.46, y: -0.48, z: 0.2, roll: -0.15, shape: "open" },
        headTilt: 0.04,
      },
      { t: 1, left: REST_LEFT, right: REST_RIGHT, headTilt: 0 },
    ],
  },
  "thank you": {
    durationMs: 2200,
    description: "Touch your fingertips near your chin, then move your open hand forward and slightly down.",
    keyframes: [
      { t: 0, left: REST_LEFT, right: REST_RIGHT, headNod: 0 },
      {
        t: 0.32,
        left: REST_LEFT,
        right: { x: 0.08, y: -0.32, z: 0.22, roll: -0.3, shape: "flat" },
        headNod: 0.05,
      },
      {
        t: 0.7,
        left: REST_LEFT,
        right: { x: 0.18, y: -0.05, z: 0.48, roll: -0.1, shape: "flat" },
        headNod: 0.1,
      },
      { t: 1, left: REST_LEFT, right: REST_RIGHT, headNod: 0 },
    ],
  },
  "how are you": {
    durationMs: 2600,
    description: "Bring both curved hands toward your chest, then open them forward with palms up.",
    keyframes: [
      { t: 0, left: REST_LEFT, right: REST_RIGHT },
      {
        t: 0.32,
        left: { x: -0.22, y: 0.05, z: 0.22, roll: 0.3, shape: "cup" },
        right: { x: 0.22, y: 0.05, z: 0.22, roll: -0.3, shape: "cup" },
        headTilt: -0.04,
      },
      {
        t: 0.68,
        left: { x: -0.46, y: 0.12, z: 0.42, roll: 0.5, shape: "open" },
        right: { x: 0.46, y: 0.12, z: 0.42, roll: -0.5, shape: "open" },
        headTilt: 0.06,
      },
      { t: 1, left: REST_LEFT, right: REST_RIGHT, headTilt: 0 },
    ],
  },
  "good morning": {
    durationMs: 2600,
    description: "Sweep your right open hand upward like the rising sun from your left forearm.",
    keyframes: [
      { t: 0, left: REST_LEFT, right: REST_RIGHT },
      {
        t: 0.3,
        left: { x: -0.15, y: 0.2, z: 0.25, roll: 0.2, shape: "flat" },
        right: { x: 0.15, y: 0.26, z: 0.28, roll: -0.2, shape: "open" },
      },
      {
        t: 0.7,
        left: { x: -0.15, y: 0.2, z: 0.25, roll: 0.2, shape: "flat" },
        right: { x: 0.36, y: -0.42, z: 0.34, roll: 0.1, shape: "open" },
        headNod: -0.04,
      },
      { t: 1, left: REST_LEFT, right: REST_RIGHT, headNod: 0 },
    ],
  },
  alright: {
    durationMs: 2000,
    description: "Raise your right hand in front of your chest with thumb extended upward.",
    keyframes: [
      { t: 0, left: REST_LEFT, right: REST_RIGHT },
      {
        t: 0.35,
        left: REST_LEFT,
        right: { x: 0.32, y: -0.05, z: 0.35, roll: 0, shape: "thumbsUp" },
        headNod: 0.07,
      },
      {
        t: 0.7,
        left: REST_LEFT,
        right: { x: 0.32, y: -0.02, z: 0.38, roll: 0.05, shape: "thumbsUp" },
        headNod: 0.04,
      },
      { t: 1, left: REST_LEFT, right: REST_RIGHT, headNod: 0 },
    ],
  },
  i: {
    durationMs: 1800,
    description: "Point your index finger inward toward the center of your chest.",
    keyframes: [
      { t: 0, left: REST_LEFT, right: REST_RIGHT },
      {
        t: 0.4,
        left: REST_LEFT,
        right: { x: 0.04, y: 0.06, z: 0.24, roll: -0.4, shape: "point" },
      },
      {
        t: 0.7,
        left: REST_LEFT,
        right: { x: 0.02, y: 0.06, z: 0.22, roll: -0.4, shape: "point" },
      },
      { t: 1, left: REST_LEFT, right: REST_RIGHT },
    ],
  },
  you: {
    durationMs: 1800,
    description: "Extend your right index finger straight forward toward the listener.",
    keyframes: [
      { t: 0, left: REST_LEFT, right: REST_RIGHT },
      {
        t: 0.4,
        left: REST_LEFT,
        right: { x: 0.14, y: 0.02, z: 0.54, roll: 0, shape: "point" },
      },
      {
        t: 0.72,
        left: REST_LEFT,
        right: { x: 0.14, y: 0.02, z: 0.56, roll: 0, shape: "point" },
      },
      { t: 1, left: REST_LEFT, right: REST_RIGHT },
    ],
  },
  happy: {
    durationMs: 2200,
    description: "Brush both flat hands upward in light circular motions over your chest.",
    keyframes: [
      { t: 0, left: REST_LEFT, right: REST_RIGHT },
      {
        t: 0.3,
        left: { x: -0.18, y: 0.14, z: 0.24, roll: 0.2, shape: "flat" },
        right: { x: 0.18, y: 0.14, z: 0.24, roll: -0.2, shape: "flat" },
      },
      {
        t: 0.65,
        left: { x: -0.24, y: -0.08, z: 0.3, roll: 0.35, shape: "open" },
        right: { x: 0.24, y: -0.08, z: 0.3, roll: -0.35, shape: "open" },
        headNod: -0.05,
      },
      { t: 1, left: REST_LEFT, right: REST_RIGHT, headNod: 0 },
    ],
  },
};

const SHAPES: HandShape[] = ["open", "flat", "cup", "point", "thumbsUp", "fist", "peace"];

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Returns curated keyframes for common signs, or deterministic procedural
 * two-hand / one-hand sign choreography for any of the 262 ISL words.
 */
export function getSignAnimation(wordOrSign: string): SignAnimationSpec {
  const key = wordOrSign.trim().toLowerCase();
  if (SIGN_PRESETS[key]) {
    return SIGN_PRESETS[key];
  }

  const h = hashString(key);
  const twoHanded = (h & 1) === 0;
  const shapeR = SHAPES[h % SHAPES.length];
  const shapeL = SHAPES[(h >> 3) % SHAPES.length];

  const rx1 = 0.18 + ((h >> 6) % 35) / 100;
  const ry1 = -0.35 + ((h >> 9) % 50) / 100;
  const rx2 = 0.28 + ((h >> 12) % 38) / 100;
  const ry2 = -0.4 + ((h >> 15) % 55) / 100;

  return {
    durationMs: 2300,
    description: `Sign "${wordOrSign}" smoothly in front of your torso while keeping both shoulders visible.`,
    keyframes: [
      { t: 0, left: REST_LEFT, right: REST_RIGHT },
      {
        t: 0.3,
        left: twoHanded
          ? { x: -rx1, y: ry1, z: 0.28, roll: 0.2, shape: shapeL }
          : REST_LEFT,
        right: { x: rx1, y: ry1, z: 0.32, roll: -0.2, shape: shapeR },
        headTilt: 0.04,
      },
      {
        t: 0.68,
        left: twoHanded
          ? { x: -rx2, y: ry2, z: 0.38, roll: -0.15, shape: shapeL }
          : REST_LEFT,
        right: { x: rx2, y: ry2, z: 0.42, roll: 0.22, shape: shapeR },
        headTilt: -0.03,
      },
      { t: 1, left: REST_LEFT, right: REST_RIGHT, headTilt: 0 },
    ],
  };
}
