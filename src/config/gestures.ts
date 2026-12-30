import classes from "@/config/classes.json";
import type { GestureMapping } from "@/types/recognition";

export const ISL_CLASSES: readonly string[] = classes;

export function cleanSignLabel(label: string): string {
  return label.replace(/^(?:\d+|Ex)\.\s*/i, "").trim();
}

export function buildSignMapping(
  rawLabel: string,
  cleanName = cleanSignLabel(rawLabel)
): GestureMapping {
  return {
    modelGesture: rawLabel,
    displayName: cleanName,
    word: cleanName.toUpperCase(),
    speechText: cleanName,
    howToSign: `Perform the "${cleanName}" Indian Sign Language sign with your upper body and hands visible.`,
  };
}

export const RECOGNITION_DEFAULTS = {
  /** Minimum softmax probability required across 262 ISL classes */
  minConfidence: 0.35,
  /** Duration (ms) a sign prediction must remain top-1 before acceptance */
  stabilityDurationMs: 550,
  /** Duration (ms) without hands before clearing temporal state & buffer */
  resetDurationMs: 700,
  /** Target landmark detection rate (fps) for smooth hand overlay */
  targetInferenceFps: 18,
  /** Frame sampling interval (ms) for the temporal ONNX model (5 fps) */
  sampleIntervalMs: 200,
  /** Minimum buffered frames (1.2s at 5 fps) before running ONNX classification */
  minWindowFrames: 6,
  /** Maximum rolling window frames (3.0s at 5 fps) */
  maxWindowFrames: 15,
  /** Minimum interval (ms) between ONNX worker classification calls */
  classifyIntervalMs: 400,
  /** Maximum number of entries kept in recognition history */
  maxHistoryItems: 25,
} as const;

/** Quick ISL words for manual testing of sentence builder & speech output */
export const QUICK_TEST_SIGNS: GestureMapping[] = [
  "48. Hello",
  "49. How are you",
  "55. Thank you",
  "51. Good Morning",
  "50. Alright",
  "3. happy",
  "40. I",
  "41. you",
].map((label) => buildSignMapping(label));
