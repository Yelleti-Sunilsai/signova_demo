import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import {
  buildSignMapping,
  RECOGNITION_DEFAULTS,
} from "@/config/gestures";
import type { SignPrediction } from "@/services/sanketClassifier";
import type { FrameArrays } from "@/services/sanketLandmarks";
import { SanketSignRecognizer } from "@/services/sanketRecognizer";
import type { GestureMapping, SystemStatus } from "@/types/recognition";
import { clearOverlayCanvas, drawHandLandmarks } from "@/utils/handOverlay";

export interface UseGestureRecognitionOptions {
  videoRef: RefObject<HTMLVideoElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  isCameraActive: boolean;
  isCameraInitializing: boolean;
  hasCameraError: boolean;
  showLandmarks: boolean;
  onGestureAccepted: (payload: {
    mapping: GestureMapping;
    confidence: number;
  }) => void;
}

export interface LiveRecognitionState {
  status: SystemStatus;
  modelReady: boolean;
  modelError: string | null;
  handsCount: number;
  detectedGestureLabel: string;
  recognizedWord: string;
  confidence: number;
  stabilityProgress: number;
  lastAcceptedMapping: GestureMapping | null;
  topPredictions: SignPrediction[];
}

export function useGestureRecognition({
  videoRef,
  canvasRef,
  isCameraActive,
  isCameraInitializing,
  hasCameraError,
  showLandmarks,
  onGestureAccepted,
}: UseGestureRecognitionOptions): LiveRecognitionState {
  const recognizerRef = useRef<SanketSignRecognizer | null>(null);
  if (!recognizerRef.current) {
    recognizerRef.current = new SanketSignRecognizer();
  }

  const onAcceptedRef = useRef(onGestureAccepted);
  onAcceptedRef.current = onGestureAccepted;

  const showLandmarksRef = useRef(showLandmarks);
  showLandmarksRef.current = showLandmarks;

  const [modelReady, setModelReady] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);

  const [liveState, setLiveState] = useState<
    Omit<LiveRecognitionState, "modelReady" | "modelError">
  >({
    status: "ai-loading",
    handsCount: 0,
    detectedGestureLabel: "None",
    recognizedWord: "Waiting for camera",
    confidence: 0,
    stabilityProgress: 0,
    lastAcceptedMapping: null,
    topPredictions: [],
  });

  // Temporal sequence buffer & worker classification refs
  const frameBufferRef = useRef<FrameArrays[]>([]);
  const lastSampleTimeRef = useRef<number>(0);
  const lastClassifyTimeRef = useRef<number>(0);
  const classifyInFlightRef = useRef<boolean>(false);
  const latestTop5Ref = useRef<SignPrediction[]>([]);

  // Stability & hold-suppression state machine
  const candidateGestureRef = useRef<string | null>(null);
  const candidateSinceRef = useRef<number>(0);
  const activeHeldGestureRef = useRef<string | null>(null);
  const noHandSinceRef = useRef<number>(0);
  const lastProcessedFrameRef = useRef<number>(0);
  const lastVideoTimeRef = useRef<number>(-1);

  // Initialize PoseLandmarker + HandLandmarker + Sanket ONNX Worker on mount
  useEffect(() => {
    let cancelled = false;
    const recognizer = recognizerRef.current ?? new SanketSignRecognizer();
    recognizerRef.current = recognizer;

    recognizer
      .initialize()
      .then(() => {
        if (cancelled) return;
        setModelReady(true);
        setModelError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setModelError(
          err instanceof Error
            ? err.message
            : "Failed to load Pose, Hand, or Sanket ONNX models."
        );
      });

    return () => {
      cancelled = true;
      recognizer.dispose();
      recognizerRef.current = null;
    };
  }, []);

  const resetTemporalState = useCallback(() => {
    frameBufferRef.current = [];
    lastSampleTimeRef.current = 0;
    lastClassifyTimeRef.current = 0;
    classifyInFlightRef.current = false;
    latestTop5Ref.current = [];
    candidateGestureRef.current = null;
    candidateSinceRef.current = 0;
    activeHeldGestureRef.current = null;
    noHandSinceRef.current = 0;
    lastVideoTimeRef.current = -1;
  }, []);

  // Sync non-streaming status transitions
  useEffect(() => {
    if (hasCameraError) {
      resetTemporalState();
      clearOverlayCanvas(canvasRef.current);
      setLiveState((prev) => ({
        ...prev,
        status: "camera-error",
        handsCount: 0,
        detectedGestureLabel: "None",
        recognizedWord: "Camera unavailable",
        confidence: 0,
        stabilityProgress: 0,
        topPredictions: [],
      }));
      return;
    }

    if (isCameraInitializing) {
      setLiveState((prev) => ({
        ...prev,
        status: "camera-initializing",
        recognizedWord: "Starting camera...",
      }));
      return;
    }

    if (!isCameraActive) {
      resetTemporalState();
      clearOverlayCanvas(canvasRef.current);
      setLiveState((prev) => ({
        ...prev,
        status: modelReady ? "ai-ready" : "ai-loading",
        handsCount: 0,
        detectedGestureLabel: "None",
        recognizedWord: modelReady
          ? "Start camera to translate"
          : "Loading AI models...",
        confidence: 0,
        stabilityProgress: 0,
        topPredictions: [],
      }));
    }
  }, [
    hasCameraError,
    isCameraInitializing,
    isCameraActive,
    modelReady,
    canvasRef,
    resetTemporalState,
  ]);

  // Main throttled detection + 5fps sequence classification loop
  useEffect(() => {
    if (!isCameraActive || !modelReady) {
      return;
    }

    let cancelled = false;
    let rafId = 0;
    const minFrameIntervalMs = 1000 / RECOGNITION_DEFAULTS.targetInferenceFps;

    const tick = (now: number) => {
      if (cancelled) return;
      rafId = requestAnimationFrame(tick);

      if (now - lastProcessedFrameRef.current < minFrameIntervalMs) {
        return;
      }

      const video = videoRef.current;
      const canvas = canvasRef.current;
      const recognizer = recognizerRef.current;
      if (!video || !recognizer || video.readyState < 2 || video.videoWidth === 0) {
        return;
      }

      if (video.currentTime === lastVideoTimeRef.current) {
        return;
      }
      lastVideoTimeRef.current = video.currentTime;
      lastProcessedFrameRef.current = now;

      if (
        canvas &&
        (canvas.width !== video.videoWidth ||
          canvas.height !== video.videoHeight)
      ) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }

      const detection = recognizer.detectFrame(video, now);
      const handsCount = detection.hands.length;

      // Case 1: No hands detected
      if (handsCount === 0) {
        if (showLandmarksRef.current) {
          drawHandLandmarks(canvas, [], {
            mirrored: true,
            poseLandmarks: detection.poseLandmarks,
          });
        } else {
          clearOverlayCanvas(canvas);
        }

        candidateGestureRef.current = null;
        candidateSinceRef.current = 0;

        if (noHandSinceRef.current === 0) {
          noHandSinceRef.current = now;
        } else if (
          now - noHandSinceRef.current >=
          RECOGNITION_DEFAULTS.resetDurationMs
        ) {
          frameBufferRef.current = [];
          latestTop5Ref.current = [];
          activeHeldGestureRef.current = null;
        }

        setLiveState((prev) => ({
          ...prev,
          status: "no-hand",
          handsCount: 0,
          detectedGestureLabel: "No hand detected",
          recognizedWord: "Show hand in frame",
          confidence: 0,
          stabilityProgress: 0,
          topPredictions: [],
        }));
        return;
      }

      // Hands detected: reset no-hand timer
      noHandSinceRef.current = 0;

      // Sample 75-landmark frame at 5 fps (every 200 ms) for the temporal Transformer
      if (
        now - lastSampleTimeRef.current >=
        RECOGNITION_DEFAULTS.sampleIntervalMs
      ) {
        lastSampleTimeRef.current = now;
        const nextBuffer = [...frameBufferRef.current, detection.frameArrays];
        if (nextBuffer.length > RECOGNITION_DEFAULTS.maxWindowFrames) {
          nextBuffer.shift();
        }
        frameBufferRef.current = nextBuffer;
      }

      // Trigger async ONNX classification in Web Worker when ready
      const buffer = frameBufferRef.current;
      if (
        buffer.length >= RECOGNITION_DEFAULTS.minWindowFrames &&
        !classifyInFlightRef.current &&
        now - lastClassifyTimeRef.current >=
          RECOGNITION_DEFAULTS.classifyIntervalMs
      ) {
        classifyInFlightRef.current = true;
        lastClassifyTimeRef.current = now;
        const snapshot = [...buffer];

        recognizer
          .classifyFrames(snapshot)
          .then((res) => {
            if (cancelled) return;
            latestTop5Ref.current = res?.top5 ?? [];
          })
          .catch(() => {
            if (cancelled) return;
            latestTop5Ref.current = [];
          })
          .finally(() => {
            classifyInFlightRef.current = false;
          });
      }

      const top = latestTop5Ref.current[0] ?? null;
      const confidence = top?.probability ?? 0;
      const isRecognized =
        top !== null && confidence >= RECOGNITION_DEFAULTS.minConfidence;

      if (showLandmarksRef.current) {
        drawHandLandmarks(canvas, detection.hands, {
          mirrored: true,
          recognized: isRecognized,
          poseLandmarks: detection.poseLandmarks,
        });
      } else {
        clearOverlayCanvas(canvas);
      }

      // Case 2: Still collecting initial frames or missing shoulders
      if (buffer.length < RECOGNITION_DEFAULTS.minWindowFrames) {
        setLiveState((prev) => ({
          ...prev,
          status: "detecting-hands",
          handsCount,
          detectedGestureLabel: detection.hasShoulders
            ? "Buffering sign motion..."
            : "Hands detected (show shoulders)",
          recognizedWord: detection.hasShoulders
            ? "Tracking sign..."
            : "Show shoulders & hands",
          confidence: 0,
          stabilityProgress:
            buffer.length / RECOGNITION_DEFAULTS.minWindowFrames,
          topPredictions: latestTop5Ref.current,
        }));
        return;
      }

      if (!top) {
        setLiveState((prev) => ({
          ...prev,
          status: "detecting-hands",
          handsCount,
          detectedGestureLabel: detection.hasShoulders
            ? "Analyzing sign..."
            : "Show shoulders in frame",
          recognizedWord: detection.hasShoulders
            ? "Analyzing..."
            : "Show shoulders & hands",
          confidence: 0,
          stabilityProgress: 0,
          topPredictions: [],
        }));
        return;
      }

      // Case 3: Prediction below confidence threshold
      if (confidence < RECOGNITION_DEFAULTS.minConfidence) {
        candidateGestureRef.current = null;
        candidateSinceRef.current = 0;

        setLiveState((prev) => ({
          ...prev,
          status: "low-confidence",
          handsCount,
          detectedGestureLabel: top.name,
          recognizedWord: "Low confidence — hold or repeat sign",
          confidence,
          stabilityProgress: 0,
          topPredictions: latestTop5Ref.current,
        }));
        return;
      }

      // Case 4: Valid ISL sign above threshold
      const mapping = buildSignMapping(top.label, top.name);

      if (activeHeldGestureRef.current === mapping.modelGesture) {
        setLiveState((prev) => ({
          ...prev,
          status: "gesture-recognized",
          handsCount,
          detectedGestureLabel: mapping.displayName,
          recognizedWord: mapping.word,
          confidence,
          stabilityProgress: 1,
          lastAcceptedMapping: mapping,
          topPredictions: latestTop5Ref.current,
        }));
        return;
      }

      if (candidateGestureRef.current !== mapping.modelGesture) {
        candidateGestureRef.current = mapping.modelGesture;
        candidateSinceRef.current = now;
      }

      const elapsed = now - candidateSinceRef.current;
      const progress = Math.min(
        1,
        elapsed / RECOGNITION_DEFAULTS.stabilityDurationMs
      );

      if (progress >= 1) {
        activeHeldGestureRef.current = mapping.modelGesture;
        candidateGestureRef.current = null;
        candidateSinceRef.current = 0;

        onAcceptedRef.current({ mapping, confidence });

        setLiveState({
          status: "gesture-recognized",
          handsCount,
          detectedGestureLabel: mapping.displayName,
          recognizedWord: mapping.word,
          confidence,
          stabilityProgress: 1,
          lastAcceptedMapping: mapping,
          topPredictions: latestTop5Ref.current,
        });
      } else {
        setLiveState((prev) => ({
          ...prev,
          status: "detecting-hands",
          handsCount,
          detectedGestureLabel: mapping.displayName,
          recognizedWord: mapping.word,
          confidence,
          stabilityProgress: progress,
          topPredictions: latestTop5Ref.current,
        }));
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [isCameraActive, modelReady, videoRef, canvasRef]);

  return {
    ...liveState,
    modelReady,
    modelError,
  };
}
