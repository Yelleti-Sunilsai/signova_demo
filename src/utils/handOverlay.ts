import type { DetectedHand, NormalizedLandmarkPoint } from "@/types/recognition";

/**
 * Standard 21-landmark hand skeleton connections (MediaPipe Hand topology).
 */
const HAND_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  // Thumb
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  // Index
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  // Middle
  [0, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  // Ring
  [0, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  // Pinky
  [0, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  // Palm
  [5, 9],
  [9, 13],
  [13, 17],
];

const FINGERTIP_INDICES = new Set([4, 8, 12, 16, 20]);

export function clearOverlayCanvas(canvas: HTMLCanvasElement | null): void {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}

const UPPER_BODY_CONNECTIONS: ReadonlyArray<readonly [number, number]> = [
  [11, 12], // shoulders
  [11, 13], // left upper arm
  [13, 15], // left forearm
  [12, 14], // right upper arm
  [14, 16], // right forearm
];

/**
 * Draws hand skeleton connections and landmark joints without obstructing the video feed.
 * Optionally draws subtle upper-body pose connections (shoulders & arms).
 * Coordinates are mirrored horizontally to match the front-facing mirrored webcam view.
 */
export function drawHandLandmarks(
  canvas: HTMLCanvasElement | null,
  hands: DetectedHand[],
  options: {
    mirrored?: boolean;
    recognized?: boolean;
    poseLandmarks?: NormalizedLandmarkPoint[] | null;
  } = {}
): void {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height);

  const mirrored = options.mirrored ?? true;

  // Draw subtle upper-body pose guide if available
  if (options.poseLandmarks && options.poseLandmarks.length >= 17) {
    ctx.strokeStyle = "rgba(168, 181, 160, 0.32)";
    ctx.lineWidth = 1.75;
    ctx.lineCap = "round";
    ctx.beginPath();
    for (const [startIdx, endIdx] of UPPER_BODY_CONNECTIONS) {
      const a = options.poseLandmarks[startIdx];
      const b = options.poseLandmarks[endIdx];
      if (!a || !b) continue;
      ctx.moveTo((mirrored ? 1 - a.x : a.x) * width, a.y * height);
      ctx.lineTo((mirrored ? 1 - b.x : b.x) * width, b.y * height);
    }
    ctx.stroke();
  }

  if (hands.length === 0) return;

  const lineColor = options.recognized
    ? "rgba(168, 181, 160, 0.92)"
    : "rgba(242, 240, 233, 0.78)";
  const pointColor = options.recognized ? "#A8B5A0" : "#F2F0E9";
  const ringColor = "rgba(32, 37, 34, 0.85)";

  for (const hand of hands) {
    const pts = hand.landmarks;
    if (pts.length < 21) continue;

    // Draw skeleton connections
    ctx.strokeStyle = lineColor;
    ctx.lineWidth = 2.25;
    ctx.lineCap = "round";
    ctx.beginPath();

    for (const [startIdx, endIdx] of HAND_CONNECTIONS) {
      const a = pts[startIdx];
      const b = pts[endIdx];
      if (!a || !b) continue;

      const ax = (mirrored ? 1 - a.x : a.x) * width;
      const ay = a.y * height;
      const bx = (mirrored ? 1 - b.x : b.x) * width;
      const by = b.y * height;

      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
    }
    ctx.stroke();

    // Draw landmark points
    for (let i = 0; i < pts.length; i++) {
      const pt = pts[i];
      const x = (mirrored ? 1 - pt.x : pt.x) * width;
      const y = pt.y * height;
      const isTip = FINGERTIP_INDICES.has(i) || i === 0;
      const radius = isTip ? 4.5 : 3;

      ctx.beginPath();
      ctx.arc(x, y, radius + 1.2, 0, Math.PI * 2);
      ctx.fillStyle = ringColor;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fillStyle = pointColor;
      ctx.fill();
    }
  }
}
