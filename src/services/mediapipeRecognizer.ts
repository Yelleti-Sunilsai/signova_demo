import {
  FilesetResolver,
  GestureRecognizer,
  type GestureRecognizerResult,
} from "@mediapipe/tasks-vision";
import type {
  DetectedHand,
  GestureRecognizerAdapter,
  RawGesturePrediction,
  RecognitionFrameResult,
} from "@/types/recognition";

const WASM_BASE_PATH = "/mediapipe/wasm";
const MODEL_ASSET_PATH = "/models/gesture_recognizer.task";

/**
 * MediaPipe Tasks Vision implementation of `GestureRecognizerAdapter`.
 * Runs 100% locally in the browser using WebAssembly + WebGL (with CPU fallback).
 */
export class MediaPipeGestureRecognizer implements GestureRecognizerAdapter {
  readonly id = "mediapipe-gesture-recognizer";
  readonly name = "MediaPipe Gesture Recognizer (Demo)";
  readonly isDemoModel = true;

  private recognizer: GestureRecognizer | null = null;
  private initPromise: Promise<void> | null = null;

  async initialize(): Promise<void> {
    if (this.recognizer) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const vision = await FilesetResolver.forVisionTasks(WASM_BASE_PATH);

      try {
        this.recognizer = await GestureRecognizer.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: MODEL_ASSET_PATH,
            delegate: "GPU",
          },
          runningMode: "VIDEO",
          numHands: 2,
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      } catch {
        // Fallback to CPU delegate if WebGL/GPU initialization fails
        this.recognizer = await GestureRecognizer.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: MODEL_ASSET_PATH,
            delegate: "CPU",
          },
          runningMode: "VIDEO",
          numHands: 2,
          minHandDetectionConfidence: 0.5,
          minHandPresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
      }
    })();

    try {
      await this.initPromise;
    } catch (error) {
      this.initPromise = null;
      throw error;
    }
  }

  recognizeVideoFrame(
    video: HTMLVideoElement,
    timestampMs: number
  ): RecognitionFrameResult {
    if (!this.recognizer) {
      return { hands: [], topGesture: null, timestampMs };
    }

    const result: GestureRecognizerResult = this.recognizer.recognizeForVideo(
      video,
      timestampMs
    );

    const hands: DetectedHand[] = (result.landmarks ?? []).map(
      (landmarks, idx) => {
        const rawHand = result.handedness?.[idx]?.[0]?.categoryName;
        const handedness =
          rawHand === "Left" || rawHand === "Right" ? rawHand : "Unknown";

        return {
          handedness,
          landmarks: landmarks.map((pt) => ({
            x: pt.x,
            y: pt.y,
            z: pt.z,
          })),
        };
      }
    );

    let topGesture: RawGesturePrediction | null = null;
    if (result.gestures && result.gestures.length > 0) {
      // Pick the highest-scoring gesture across detected hands
      for (let i = 0; i < result.gestures.length; i++) {
        const category = result.gestures[i]?.[0];
        if (!category) continue;
        if (!topGesture || category.score > topGesture.confidence) {
          topGesture = {
            gestureName: category.categoryName,
            confidence: category.score,
            handedness: result.handedness?.[i]?.[0]?.categoryName,
          };
        }
      }
    }

    return {
      hands,
      topGesture,
      timestampMs,
    };
  }

  dispose(): void {
    if (this.recognizer) {
      this.recognizer.close();
      this.recognizer = null;
    }
    this.initPromise = null;
  }
}
