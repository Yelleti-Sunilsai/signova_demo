export type SystemStatus =
  | "idle"
  | "camera-initializing"
  | "ai-loading"
  | "ai-ready"
  | "camera-active"
  | "no-hand"
  | "detecting-hands"
  | "low-confidence"
  | "gesture-recognized"
  | "camera-error";

export type CameraErrorType =
  | "permission-denied"
  | "not-found"
  | "in-use"
  | "not-supported"
  | "unknown";

export interface NormalizedLandmarkPoint {
  x: number;
  y: number;
  z: number;
}

export interface DetectedHand {
  handedness: "Left" | "Right" | "Unknown";
  landmarks: NormalizedLandmarkPoint[];
}

export interface RawGesturePrediction {
  /** Raw label emitted by the underlying AI model (e.g. "Open_Palm") */
  gestureName: string;
  /** Confidence score in [0, 1] */
  confidence: number;
  /** Handedness for this gesture if available */
  handedness?: string;
}

export interface RecognitionFrameResult {
  hands: DetectedHand[];
  topGesture: RawGesturePrediction | null;
  timestampMs: number;
}

export interface GestureMapping {
  /** Raw gesture identifier from the recognizer model */
  modelGesture: string;
  /** Human-readable gesture label */
  displayName: string;
  /** Word or short phrase shown in the UI */
  word: string;
  /** Text passed to the speech synthesizer (defaults to word) */
  speechText: string;
  /** Brief description of how to form the gesture */
  howToSign: string;
  /** Optional minimum confidence override in [0, 1] */
  minConfidence?: number;
}

export interface HistoryEntry {
  id: string;
  gestureName: string;
  word: string;
  confidence: number;
  timestamp: number;
}

export interface SpeechSettings {
  muted: boolean;
  autoSpeak: boolean;
  rate: number;
  voiceURI: string;
  language: string;
}

/**
 * Pluggable recognizer adapter interface.
 * Allows swapping MediaPipe's built-in demo GestureRecognizer for a custom
 * TensorFlow.js / ONNX ISL classifier or a Bluetooth wearable glove bridge.
 */
export interface GestureRecognizerAdapter {
  readonly id: string;
  readonly name: string;
  readonly isDemoModel: boolean;
  initialize(): Promise<void>;
  recognizeVideoFrame(
    video: HTMLVideoElement,
    timestampMs: number
  ): RecognitionFrameResult;
  dispose(): void;
}
