import {
  FilesetResolver,
  HandLandmarker,
  PoseLandmarker,
} from "@mediapipe/tasks-vision";
import type {
  ClassifierWorkerRequest,
  ClassifierWorkerResponse,
} from "@/services/sanketClassifier.worker";
import type { SignPrediction } from "@/services/sanketClassifier";
import {
  frameArraysFromPoseHands,
  hasBothShoulders,
  normalizeLandmarks,
  type FrameArrays,
} from "@/services/sanketLandmarks";
import type {
  DetectedHand,
  NormalizedLandmarkPoint,
} from "@/types/recognition";

const WASM_BASE_PATH = "/mediapipe/wasm";
const POSE_MODEL_PATH = "/models/pose_landmarker_lite.task";
const HAND_MODEL_PATH = "/models/hand_landmarker.task";
const ONNX_MODEL_PATH = "/models/transformer-frame-step6-seed2.onnx";

export interface SanketFrameDetection {
  hands: DetectedHand[];
  poseLandmarks: NormalizedLandmarkPoint[] | null;
  frameArrays: FrameArrays;
  hasShoulders: boolean;
  timestampMs: number;
}

type WorkerPending = {
  resolve: (res: Extract<ClassifierWorkerResponse, { ok: true }>) => void;
  reject: (err: Error) => void;
};

/**
 * Full Indian Sign Language (262-class) recognizer combining:
 * - MediaPipe PoseLandmarker (`pose_landmarker_lite.task`)
 * - MediaPipe HandLandmarker (`hand_landmarker.task`)
 * - Sanket Temporal Transformer ONNX model (`transformer-frame-step6-seed2.onnx`) in a Web Worker
 */
export class SanketSignRecognizer {
  readonly id = "sanket-isl-transformer";
  readonly name = "Sanket ISL Transformer (262 Signs)";

  private poseLandmarker: PoseLandmarker | null = null;
  private handLandmarker: HandLandmarker | null = null;
  private worker: Worker | null = null;
  private initPromise: Promise<void> | null = null;
  private nextRequestId = 0;
  private readonly pending = new Map<number, WorkerPending>();

  async initialize(): Promise<void> {
    if (this.poseLandmarker && this.handLandmarker && this.worker) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      const visionPromise = FilesetResolver.forVisionTasks(WASM_BASE_PATH);
      const workerPromise = this.startWorkerAndLoadModel();

      const vision = await visionPromise;

      const [pose, hand] = await Promise.all([
        this.createPoseLandmarker(vision),
        this.createHandLandmarker(vision),
        workerPromise,
      ]);

      this.poseLandmarker = pose;
      this.handLandmarker = hand;
    })();

    try {
      await this.initPromise;
    } catch (error) {
      this.initPromise = null;
      this.dispose();
      throw error;
    }
  }

  private async createPoseLandmarker(
    vision: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>
  ): Promise<PoseLandmarker> {
    try {
      return await PoseLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: POSE_MODEL_PATH, delegate: "GPU" },
        runningMode: "VIDEO",
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
    } catch {
      return await PoseLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: POSE_MODEL_PATH, delegate: "CPU" },
        runningMode: "VIDEO",
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
    }
  }

  private async createHandLandmarker(
    vision: Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>>
  ): Promise<HandLandmarker> {
    try {
      return await HandLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: HAND_MODEL_PATH, delegate: "GPU" },
        runningMode: "VIDEO",
        numHands: 2,
        minHandDetectionConfidence: 0.5,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
    } catch {
      return await HandLandmarker.createFromOptions(vision, {
        baseOptions: { modelAssetPath: HAND_MODEL_PATH, delegate: "CPU" },
        runningMode: "VIDEO",
        numHands: 2,
        minHandDetectionConfidence: 0.5,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
    }
  }

  private async startWorkerAndLoadModel(): Promise<void> {
    const worker = new Worker(
      new URL("./sanketClassifier.worker.ts", import.meta.url),
      { type: "module" }
    );

    worker.onmessage = (event: MessageEvent<ClassifierWorkerResponse>) => {
      const waiting = this.pending.get(event.data.id);
      if (!waiting) return;
      this.pending.delete(event.data.id);
      if (event.data.ok) {
        waiting.resolve(event.data);
      } else {
        waiting.reject(new Error(event.data.error));
      }
    };

    worker.onerror = (event) => {
      this.failAllPending(new Error(event.message || "Classifier worker error"));
    };

    this.worker = worker;

    const response = await this.sendWorkerRequest({
      type: "load",
      url: ONNX_MODEL_PATH,
    });
    if (response.type !== "load") {
      throw new Error("Unexpected response while loading ONNX model");
    }
  }

  private sendWorkerRequest(
    payload:
      | Omit<Extract<ClassifierWorkerRequest, { type: "load" }>, "id">
      | Omit<Extract<ClassifierWorkerRequest, { type: "classify" }>, "id">
  ): Promise<Extract<ClassifierWorkerResponse, { ok: true }>> {
    if (!this.worker) {
      return Promise.reject(new Error("Classifier worker is not running"));
    }
    const id = this.nextRequestId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker!.postMessage({ ...payload, id });
    });
  }

  private failAllPending(error: Error): void {
    for (const waiting of this.pending.values()) {
      waiting.reject(error);
    }
    this.pending.clear();
  }

  /**
   * Detect pose + hand landmarks on the current video frame.
   */
  detectFrame(
    video: HTMLVideoElement,
    timestampMs: number
  ): SanketFrameDetection {
    if (!this.poseLandmarker || !this.handLandmarker) {
      return {
        hands: [],
        poseLandmarks: null,
        frameArrays: { points: [], mask: [] },
        hasShoulders: false,
        timestampMs,
      };
    }

    const poseResult = this.poseLandmarker.detectForVideo(video, timestampMs);
    const handResult = this.handLandmarker.detectForVideo(video, timestampMs);

    const hands: DetectedHand[] = (handResult.landmarks ?? []).map(
      (landmarks, idx) => {
        const rawHand = handResult.handedness?.[idx]?.[0]?.categoryName;
        const handedness =
          rawHand === "Left" || rawHand === "Right" ? rawHand : "Unknown";
        return {
          handedness,
          landmarks: landmarks.map((pt) => ({ x: pt.x, y: pt.y, z: pt.z })),
        };
      }
    );

    const rawPose = poseResult.landmarks?.[0];
    const poseLandmarks: NormalizedLandmarkPoint[] | null = rawPose
      ? rawPose.map((pt) => ({ x: pt.x, y: pt.y, z: pt.z }))
      : null;

    const aspect =
      video.videoHeight > 0 ? video.videoWidth / video.videoHeight : 16 / 9;

    const frameArrays = frameArraysFromPoseHands(poseResult, handResult, aspect);
    const hasShoulders = hasBothShoulders(frameArrays.mask);

    return {
      hands,
      poseLandmarks,
      frameArrays,
      hasShoulders,
      timestampMs,
    };
  }

  /**
   * Normalize a buffered sequence of frames and classify it via the ONNX Web Worker.
   * Returns null if normalization fails (e.g. no frame with both shoulders).
   */
  async classifyFrames(
    frames: FrameArrays[]
  ): Promise<{ top5: SignPrediction[]; ms: number } | null> {
    if (frames.length === 0) return null;

    const normalized = normalizeLandmarks({
      points: frames.map((f) => f.points),
      mask: frames.map((f) => f.mask),
    });
    if (!normalized) return null;

    const response = await this.sendWorkerRequest({
      type: "classify",
      landmarks: normalized.points,
      mask: normalized.mask,
    });
    if (response.type !== "classify") {
      throw new Error("Unexpected response from ONNX classifier worker");
    }
    return { top5: response.top5, ms: response.ms };
  }

  dispose(): void {
    if (this.poseLandmarker) {
      this.poseLandmarker.close();
      this.poseLandmarker = null;
    }
    if (this.handLandmarker) {
      this.handLandmarker.close();
      this.handLandmarker = null;
    }
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    this.failAllPending(new Error("Recognizer disposed"));
    this.initPromise = null;
  }
}
