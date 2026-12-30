import type { GestureMapping } from "@/types/recognition";

/**
 * Centralized Demo Gesture Mapping Configuration.
 *
 * IMPORTANT: These are demo gesture mappings built on top of MediaPipe's
 * pre-trained GestureRecognizer categories — NOT a complete Indian Sign Language
 * (ISL) vocabulary. Each MediaPipe category is mapped 1-to-1 to avoid ambiguity.
 *
 * To customize or add new mappings:
 * 1. Add an entry to `DEMO_GESTURE_MAPPINGS` keyed by the model's gesture label.
 * 2. Update `word` and `speechText` as needed.
 * 3. For custom ISL signs not in MediaPipe's 7 built-in gestures, plug in a
 *    custom `GestureRecognizerAdapter` in `src/services/`.
 */
export const DEMO_GESTURE_MAPPINGS: Record<string, GestureMapping> = {
  Open_Palm: {
    modelGesture: "Open_Palm",
    displayName: "Open Palm",
    word: "HELLO",
    speechText: "Hello",
    howToSign: "Raise an open hand with all five fingers extended toward the camera.",
  },
  Closed_Fist: {
    modelGesture: "Closed_Fist",
    displayName: "Closed Fist",
    word: "STOP",
    speechText: "Stop",
    howToSign: "Close all fingers into a firm fist facing the camera.",
  },
  Thumb_Up: {
    modelGesture: "Thumb_Up",
    displayName: "Thumbs Up",
    word: "YES",
    speechText: "Yes",
    howToSign: "Extend your thumb upward with the remaining fingers curled.",
  },
  Thumb_Down: {
    modelGesture: "Thumb_Down",
    displayName: "Thumbs Down",
    word: "NO",
    speechText: "No",
    howToSign: "Point your thumb downward with the remaining fingers curled.",
  },
  Victory: {
    modelGesture: "Victory",
    displayName: "Victory / V-Sign",
    word: "PEACE",
    speechText: "Peace",
    howToSign: "Extend your index and middle fingers in a V shape.",
  },
  Pointing_Up: {
    modelGesture: "Pointing_Up",
    displayName: "Pointing Up",
    word: "WAIT",
    speechText: "Wait",
    howToSign: "Extend only your index finger straight upward.",
  },
  ILoveYou: {
    modelGesture: "ILoveYou",
    displayName: "I Love You",
    word: "LOVE",
    speechText: "Love",
    howToSign: "Extend thumb, index, and pinky fingers while keeping middle and ring curled.",
  },
};

export const RECOGNITION_DEFAULTS = {
  /** Minimum model confidence required to consider a gesture valid */
  minConfidence: 0.62,
  /** Duration (ms) a gesture must be held steadily before being accepted */
  stabilityDurationMs: 550,
  /** Duration (ms) of neutral/no-hand state required before re-accepting the same gesture */
  resetDurationMs: 650,
  /** Target inference rate in frames per second to keep CPU usage low */
  targetInferenceFps: 18,
  /** Maximum number of entries kept in recognition history */
  maxHistoryItems: 25,
} as const;

export function resolveGestureMapping(
  rawGestureName: string | null | undefined
): GestureMapping | null {
  if (!rawGestureName || rawGestureName === "None") {
    return null;
  }
  return DEMO_GESTURE_MAPPINGS[rawGestureName] ?? null;
}

export const SUPPORTED_DEMO_GESTURES_LIST: GestureMapping[] = Object.values(
  DEMO_GESTURE_MAPPINGS
);
