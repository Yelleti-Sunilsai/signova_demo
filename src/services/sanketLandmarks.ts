import type {
  HandLandmarkerResult,
  NormalizedLandmark,
  PoseLandmarkerResult,
} from "@mediapipe/tasks-vision";

export const NUM_LANDMARKS = 75;
export const LEFT_SHOULDER = 11;
export const RIGHT_SHOULDER = 12;

const POSE_LEFT_WRIST = 15;
const POSE_RIGHT_WRIST = 16;
const MIN_SHOULDER_WIDTH = 1e-6;

export interface FrameArrays {
  points: number[][];
  mask: boolean[];
}

export interface LandmarkSequence {
  points: number[][][];
  mask: boolean[][];
}

function wristDistance(
  hand: NormalizedLandmark[],
  wrist: NormalizedLandmark,
  aspect: number
): number {
  return Math.hypot((hand[0].x - wrist.x) * aspect, hand[0].y - wrist.y);
}

/**
 * Assign detected hands to subject's left/right based on wrist proximity
 * to MediaPipe Pose wrists (indices 15 and 16).
 */
export function assignHands(
  pose: NormalizedLandmark[] | undefined,
  hands: NormalizedLandmark[][],
  aspect: number
): { left?: NormalizedLandmark[]; right?: NormalizedLandmark[] } {
  if (!pose?.length || hands.length === 0) return {};
  if (pose.length !== 33) return {};

  const leftWrist = pose[POSE_LEFT_WRIST];
  const rightWrist = pose[POSE_RIGHT_WRIST];

  if (hands.length === 1) {
    const [only] = hands;
    return wristDistance(only, leftWrist, aspect) <=
      wristDistance(only, rightWrist, aspect)
      ? { left: only }
      : { right: only };
  }

  const [a, b] = hands;
  const straight =
    wristDistance(a, leftWrist, aspect) + wristDistance(b, rightWrist, aspect);
  const swapped =
    wristDistance(a, rightWrist, aspect) + wristDistance(b, leftWrist, aspect);
  return straight <= swapped ? { left: a, right: b } : { left: b, right: a };
}

/**
 * Convert PoseLandmarker + HandLandmarker results into a 75-point frame
 * (33 pose + 21 left hand + 21 right hand) with x/z scaled by aspect ratio.
 */
export function frameArraysFromPoseHands(
  poseResult: Pick<PoseLandmarkerResult, "landmarks">,
  handResult: Pick<HandLandmarkerResult, "landmarks">,
  aspect: number
): FrameArrays {
  const points = Array.from({ length: NUM_LANDMARKS }, () => [0, 0, 0]);
  const mask = new Array<boolean>(NUM_LANDMARKS).fill(false);

  const pose = poseResult.landmarks[0];
  const { left, right } = assignHands(pose, handResult.landmarks, aspect);

  const fillRegion = (
    landmarks: NormalizedLandmark[] | undefined,
    start: number,
    expectedLength: number
  ) => {
    if (!landmarks || landmarks.length !== expectedLength) return;
    for (let i = 0; i < expectedLength; i++) {
      const p = landmarks[i];
      points[start + i] = [p.x * aspect, p.y, p.z * aspect];
      mask[start + i] = true;
    }
  };

  fillRegion(pose, 0, 33);
  fillRegion(left, 33, 21);
  fillRegion(right, 54, 21);

  return { points, mask };
}

export function hasBothShoulders(mask: boolean[]): boolean {
  return Boolean(mask[LEFT_SHOULDER] && mask[RIGHT_SHOULDER]);
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * Center a sequence on median shoulder midpoint and scale by median shoulder width.
 * Returns null if no frame has both shoulders detected or shoulder width is too small.
 */
export function normalizeLandmarks({
  points,
  mask,
}: LandmarkSequence): LandmarkSequence | null {
  const centreX: number[] = [];
  const centreY: number[] = [];
  const widths: number[] = [];

  for (let f = 0; f < points.length; f++) {
    if (!mask[f][LEFT_SHOULDER] || !mask[f][RIGHT_SHOULDER]) continue;
    const [lx, ly] = points[f][LEFT_SHOULDER];
    const [rx, ry] = points[f][RIGHT_SHOULDER];
    centreX.push((lx + rx) / 2);
    centreY.push((ly + ry) / 2);
    widths.push(Math.hypot(lx - rx, ly - ry));
  }

  if (widths.length === 0) return null;

  const cx = median(centreX);
  const cy = median(centreY);
  const scale = median(widths);
  if (scale <= MIN_SHOULDER_WIDTH) return null;

  return {
    points: points.map((frame, f) =>
      frame.map(([x, y, z], i) =>
        mask[f][i]
          ? [(x - cx) / scale, (y - cy) / scale, z / scale]
          : [0, 0, 0]
      )
    ),
    mask: mask.map((frame) => [...frame]),
  };
}
