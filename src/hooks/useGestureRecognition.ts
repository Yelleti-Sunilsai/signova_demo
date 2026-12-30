import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import {
  RECOGNITION_DEFAULTS,
  resolveGestureMapping,
} from "@/config/gestures";
import { MediaPipeGestureRecognizer } from "@/services/mediapipeRecognizer";
import type {
  GestureMapping,
  GestureRecognizerAdapter,
  SystemStatus,
} from "@/types/recognition";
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
  recognizerAdapter?: GestureRecognizerAdapter;
}

export interface LiveRecognitionState {
  status: SystemStatus;
  modelReady: boolean;
  modelError: string | null;
  handsCount: number;
  detectedGestureLabel: string;
  recognizedWord: string;
  confidence: number;
  stabilityProgress: number; // 0 to 1 while holding a gesture before acceptance
  lastAcceptedMapping: GestureMapping | null;
}

export function useGestureRecognition({
  videoRef,
  canvasRef,
  isCameraActive,
  isCameraInitializing,
  hasCameraError,
  showLandmarks,
  onGestureAccepted,
  recognizerAdapter,
}: UseGestureRecognitionOptions): LiveRecognitionState {
  const adapterRef = useRef<GestureRecognizerAdapter>(
    recognizerAdapter ?? new MediaPipeGestureRecognizer()
  );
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
  });

  // Refs for temporal stability & hold-suppression state machine
  const candidateGestureRef = useRef<string | null>(null);
  const candidateSinceRef = useRef<number>(0);
  const activeHeldGestureRef = useRef<string | null>(null);
  const neutralSinceRef = useRef<number>(0);
  const lastProcessedFrameRef = useRef<number>(0);
  const lastVideoTimeRef = useRef<number>(-1);

  // Initialize AI model on mount
  useEffect(() => {
    let cancelled = false;
    const adapter = adapterRef.current;

    adapter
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
            : "Failed to load the MediaPipe Gesture Recognizer model."
        );
      });

    return () => {
      cancelled = true;
      adapter.dispose();
    };
  }, []);

  const resetTemporalState = useCallback(() => {
    candidateGestureRef.current = null;
    candidateSinceRef.current = 0;
    activeHeldGestureRef.current = null;
    neutralSinceRef.current = 0;
    lastVideoTimeRef.current = -1;
  }, []);

  // Sync non-streaming status transitions (camera off / initializing / error)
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
          : "Loading AI model...",
        confidence: 0,
        stabilityProgress: 0,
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

  // Main throttled recognition loop
  useEffect(() => {
    if (!isCameraActive || !modelReady) {
      return;
    }

    let rafId = 0;
    const minFrameIntervalMs = 1000 / RECOGNITION_DEFAULTS.targetInferenceFps;

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);

      if (now - lastProcessedFrameRef.current < minFrameIntervalMs) {
        return;
      }

      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || video.readyState < 2 || video.videoWidth === 0) {
        return;
      }

      // Skip duplicate video frames
      if (video.currentTime === lastVideoTimeRef.current) {
        return;
      }
      lastVideoTimeRef.current = video.currentTime;
      lastProcessedFrameRef.current = now;

      // Keep overlay canvas matched to video resolution
      if (
        canvas &&
        (canvas.width !== video.videoWidth ||
          canvas.height !== video.videoHeight)
      ) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }

      const frame = adapterRef.current.recognizeVideoFrame(video, now);
      const handsCount = frame.hands.length;

      // Case 1: No hand detected
      if (handsCount === 0) {
        if (showLandmarksRef.current) {
          clearOverlayCanvas(canvas);
        }

        candidateGestureRef.current = null;
        candidateSinceRef.current = 0;

        if (activeHeldGestureRef.current !== null) {
          if (neutralSinceRef.current === 0) {
            neutralSinceRef.current = now;
          } else if (
            now - neutralSinceRef.current >=
            RECOGNITION_DEFAULTS.resetDurationMs
          ) {
            activeHeldGestureRef.current = null;
            neutralSinceRef.current = 0;
          }
        }

        setLiveState((prev) => ({
          ...prev,
          status: "no-hand",
          handsCount: 0,
          detectedGestureLabel: "No hand detected",
          recognizedWord: "Show hand in frame",
          confidence: 0,
          stabilityProgress: 0,
        }));
        return;
      }

      // Hand(s) detected
      const top = frame.topGesture;
      const rawName = top?.gestureName ?? "None";
      const confidence = top?.confidence ?? 0;
      const mapping = resolveGestureMapping(rawName);
      const threshold =
        mapping?.minConfidence ?? RECOGNITION_DEFAULTS.minConfidence;

      const isRecognizedMapped =
        mapping !== null && confidence >= threshold;

      if (showLandmarksRef.current) {
        drawHandLandmarks(canvas, frame.hands, {
          mirrored: true,
          recognized: isRecognizedMapped,
        });
      } else {
        clearOverlayCanvas(canvas);
      }

      // Case 2: Unmapped or "None" gesture -> "Gesture not recognized"
      if (mapping === null) {
        candidateGestureRef.current = null;
        candidateSinceRef.current = 0;

        if (activeHeldGestureRef.current !== null) {
          if (neutralSinceRef.current === 0) {
            neutralSinceRef.current = now;
          } else if (
            now - neutralSinceRef.current >=
            RECOGNITION_DEFAULTS.resetDurationMs
          ) {
            activeHeldGestureRef.current = null;
            neutralSinceRef.current = 0;
          }
        }

        setLiveState((prev) => ({
          ...prev,
          status: "detecting-hands",
          handsCount,
          detectedGestureLabel:
            rawName === "None" ? "Unclassified hand pose" : rawName,
          recognizedWord: "Gesture not recognized",
          confidence,
          stabilityProgress: 0,
        }));
        return;
      }

      // Case 3: Mapped gesture but below confidence threshold
      if (confidence < threshold) {
        candidateGestureRef.current = null;
        candidateSinceRef.current = 0;

        setLiveState((prev) => ({
          ...prev,
          status: "low-confidence",
          handsCount,
          detectedGestureLabel: mapping.displayName,
          recognizedWord: "Low confidence — hold steady",
          confidence,
          stabilityProgress: 0,
        }));
        return;
      }

      // Case 4: Valid mapped gesture above threshold
      neutralSinceRef.current = 0;

      // If this exact gesture is already accepted & being held, suppress re-trigger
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
        }));
        return;
      }

      // Track stability window before accepting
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
        }));
      }
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [isCameraActive, modelReady, videoRef, canvasRef]);

  return {
    ...liveState,
    modelReady,
    modelError,
  };
}
