import { useCallback, useEffect, useRef, useState } from "react";
import type { CameraErrorType } from "@/types/recognition";

export interface WebcamState {
  isActive: boolean;
  isInitializing: boolean;
  error: CameraErrorType | null;
  errorMessage: string | null;
}

function classifyCameraError(err: unknown): {
  type: CameraErrorType;
  message: string;
} {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return {
      type: "not-supported",
      message:
        "Camera access is not supported in this browser or requires a secure (HTTPS/localhost) context.",
    };
  }

  if (err instanceof DOMException) {
    switch (err.name) {
      case "NotAllowedError":
      case "PermissionDeniedError":
        return {
          type: "permission-denied",
          message:
            "Camera permission was denied. Allow camera access in your browser site settings and try again.",
        };
      case "NotFoundError":
      case "DevicesNotFoundError":
        return {
          type: "not-found",
          message:
            "No webcam was detected. Connect a camera or check your system privacy settings.",
        };
      case "NotReadableError":
      case "TrackStartError":
        return {
          type: "in-use",
          message:
            "Your webcam is currently in use by another application or browser tab.",
        };
      default:
        return {
          type: "unknown",
          message: err.message || "Unable to access the webcam.",
        };
    }
  }

  return {
    type: "unknown",
    message: "An unexpected error occurred while starting the camera.",
  };
}

export function useWebcam() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [state, setState] = useState<WebcamState>({
    isActive: false,
    isInitializing: false,
    error: null,
    errorMessage: null,
  });

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }

    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }

    setState({
      isActive: false,
      isInitializing: false,
      error: null,
      errorMessage: null,
    });
  }, []);

  const startCamera = useCallback(async () => {
    if (streamRef.current) {
      return true;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      const classified = classifyCameraError(null);
      setState({
        isActive: false,
        isInitializing: false,
        error: classified.type,
        errorMessage: classified.message,
      });
      return false;
    }

    setState({
      isActive: false,
      isInitializing: true,
      error: null,
      errorMessage: null,
    });

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: "user",
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = stream;

      const video = videoRef.current;
      if (video) {
        video.srcObject = stream;
        await video.play();
      }

      setState({
        isActive: true,
        isInitializing: false,
        error: null,
        errorMessage: null,
      });
      return true;
    } catch (err) {
      const classified = classifyCameraError(err);
      setState({
        isActive: false,
        isInitializing: false,
        error: classified.type,
        errorMessage: classified.message,
      });
      return false;
    }
  }, []);

  // Ensure camera stream is always released on unmount
  useEffect(() => {
    return () => {
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }
    };
  }, []);

  return {
    videoRef,
    ...state,
    startCamera,
    stopCamera,
  };
}
