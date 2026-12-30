import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Camera,
  CameraOff,
  Delete,
  Eye,
  EyeOff,
  Hand,
  History,
  MessageSquarePlus,
  Plus,
  RotateCcw,
  ShieldAlert,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { StatusBadge } from "@/components/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import {
  RECOGNITION_DEFAULTS,
  SUPPORTED_DEMO_GESTURES_LIST,
} from "@/config/gestures";
import { useGestureRecognition } from "@/hooks/useGestureRecognition";
import { useWebcam } from "@/hooks/useWebcam";
import { speechService, type AvailableVoice } from "@/services/speechService";
import type {
  GestureMapping,
  HistoryEntry,
  SpeechSettings,
} from "@/types/recognition";

interface LiveTranslatorDashboardProps {
  autoStartSignal?: number;
}

export function LiveTranslatorDashboard({
  autoStartSignal = 0,
}: LiveTranslatorDashboardProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const {
    videoRef,
    isActive: isCameraActive,
    isInitializing: isCameraInitializing,
    error: cameraError,
    errorMessage: cameraErrorMessage,
    startCamera,
    stopCamera,
  } = useWebcam();

  const [showLandmarks, setShowLandmarks] = useState(true);
  const [autoAddToSentence, setAutoAddToSentence] = useState(true);
  const [sentenceWords, setSentenceWords] = useState<string[]>([]);
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  const [voices, setVoices] = useState<AvailableVoice[]>([]);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [speechSettings, setSpeechSettings] = useState<SpeechSettings>({
    muted: false,
    autoSpeak: true,
    rate: 1.0,
    voiceURI: "",
    language: "en-US",
  });

  const speechSettingsRef = useRef(speechSettings);
  speechSettingsRef.current = speechSettings;

  const autoAddRef = useRef(autoAddToSentence);
  autoAddRef.current = autoAddToSentence;

  const speechSupported = speechService.isSupported();

  // Load available browser TTS voices
  useEffect(() => {
    const syncVoices = () => {
      const list = speechService.getVoices("en");
      setVoices(list);
      if (list.length > 0) {
        setSpeechSettings((prev) => {
          if (prev.voiceURI && list.some((v) => v.voiceURI === prev.voiceURI)) {
            return prev;
          }
          const defaultVoice =
            list.find((v) => v.name.includes("Google") && v.lang.startsWith("en")) ??
            list.find((v) => v.default) ??
            list[0];
          return { ...prev, voiceURI: defaultVoice?.voiceURI ?? "" };
        });
      }
    };

    syncVoices();
    return speechService.subscribeVoicesChanged(syncVoices);
  }, []);

  // Trigger camera start when user clicks "Start Translating" in Hero
  useEffect(() => {
    if (autoStartSignal > 0 && !isCameraActive && !isCameraInitializing) {
      speechService.unlock();
      void startCamera();
    }
  }, [autoStartSignal, isCameraActive, isCameraInitializing, startCamera]);

  const handleStartCamera = () => {
    speechService.unlock();
    void startCamera();
  };

  const speakText = useCallback((text: string) => {
    const current = speechSettingsRef.current;
    if (current.muted || !text.trim()) return;
    setSpeechError(null);
    speechService.speak(text, current, {
      onStart: () => setIsSpeaking(true),
      onEnd: () => setIsSpeaking(false),
      onError: (reason) => {
        setIsSpeaking(false);
        setSpeechError(reason);
      },
    });
  }, []);

  const handleGestureAccepted = useCallback(
    ({
      mapping,
      confidence,
    }: {
      mapping: GestureMapping;
      confidence: number;
    }) => {
      setHistory((prev) => [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          gestureName: mapping.displayName,
          word: mapping.word,
          confidence,
          timestamp: Date.now(),
        },
        ...prev.slice(0, RECOGNITION_DEFAULTS.maxHistoryItems - 1),
      ]);

      if (autoAddRef.current) {
        setSentenceWords((prev) => [...prev, mapping.word]);
      }

      if (speechSettingsRef.current.autoSpeak && !speechSettingsRef.current.muted) {
        speakText(mapping.speechText);
      }
    },
    [speakText]
  );

  const recognition = useGestureRecognition({
    videoRef,
    canvasRef,
    isCameraActive,
    isCameraInitializing,
    hasCameraError: cameraError !== null,
    showLandmarks,
    onGestureAccepted: handleGestureAccepted,
  });

  const handleToggleMute = () => {
    setSpeechSettings((prev) => {
      const nextMuted = !prev.muted;
      if (nextMuted) {
        speechService.stop();
        setIsSpeaking(false);
      }
      return { ...prev, muted: nextMuted };
    });
  };

  const handleSpeakAgain = () => {
    const target = recognition.lastAcceptedMapping?.speechText;
    if (target) {
      speakText(target);
    }
  };

  const handleManualAddWord = (word: string) => {
    setSentenceWords((prev) => [...prev, word]);
  };

  const handleRemoveLastWord = () => {
    setSentenceWords((prev) => prev.slice(0, -1));
  };

  const handleClearSentence = () => {
    setSentenceWords([]);
  };

  const handleSpeakSentence = () => {
    if (sentenceWords.length === 0) return;
    speakText(sentenceWords.join(" "));
  };

  const confidencePct = Math.round(recognition.confidence * 100);
  const cameraStatusLabel = cameraError
    ? "Camera Error"
    : isCameraInitializing
      ? "Camera Initializing"
      : isCameraActive
        ? "Camera Active"
        : "Camera Standby";

  return (
    <section id="translator" className="py-12 sm:py-16">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
              Interactive Prototype
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight mt-1">
              Live Translator Dashboard
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="font-mono text-[11px]">
              Demo Vocabulary: 7 Signs (MediaPipe)
            </Badge>
            <StatusBadge status={recognition.status} />
          </div>
        </div>

        {recognition.modelError && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-xl border border-destructive/40 bg-destructive/10 p-4 text-sm text-destructive"
          >
            <AlertCircle className="h-5 w-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">AI Model Initialization Failed</p>
              <p className="text-xs opacity-90 mt-0.5">
                {recognition.modelError}
              </p>
            </div>
          </div>
        )}

        {/* TOP GRID: LEFT PANEL (Webcam) + RIGHT PANEL (AI Recognition & Speech) */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* LEFT PANEL: Webcam Feed & Controls */}
          <Card className="lg:col-span-7 flex flex-col overflow-hidden">
            <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-border/70 pb-4">
              <div>
                <CardTitle>Webcam Vision Feed</CardTitle>
                <CardDescription className="mt-1">
                  Front-facing camera with 21-point hand landmark overlay
                </CardDescription>
              </div>
              <Badge
                variant={
                  cameraError
                    ? "destructive"
                    : isCameraActive
                      ? "success"
                      : "secondary"
                }
                className="font-mono text-[11px]"
              >
                {cameraStatusLabel}
              </Badge>
            </CardHeader>

            <CardContent className="p-5 space-y-4 flex-1 flex flex-col">
              {/* Video + Canvas Viewport */}
              <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-border bg-signova-bg">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  aria-label="Live webcam feed for sign language recognition"
                  className={`h-full w-full object-cover -scale-x-100 transition-opacity duration-300 ${
                    isCameraActive ? "opacity-100" : "opacity-0"
                  }`}
                />
                <canvas
                  ref={canvasRef}
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                />

                {/* Top-left hand detection HUD */}
                {isCameraActive && (
                  <div className="absolute top-3 left-3 flex items-center gap-2 rounded-lg bg-signova-bg/80 px-3 py-1.5 text-xs font-mono text-signova-surface backdrop-blur-sm border border-signova-secondary/60">
                    <Hand className="h-3.5 w-3.5 text-signova-accent" />
                    <span>
                      {recognition.handsCount === 0
                        ? "0 Hands"
                        : recognition.handsCount === 1
                          ? "1 Hand Detected"
                          : `${recognition.handsCount} Hands Detected`}
                    </span>
                  </div>
                )}

                {/* Standby / Error Overlay */}
                {!isCameraActive && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-signova-surface">
                    {cameraError ? (
                      <>
                        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-destructive/20 text-red-300">
                          <ShieldAlert className="h-6 w-6" />
                        </div>
                        <p className="font-display text-base font-semibold">
                          Camera Access Issue
                        </p>
                        <p className="mt-1.5 max-w-md text-xs text-signova-surface/75 leading-relaxed">
                          {cameraErrorMessage}
                        </p>
                        <Button
                          variant="accent"
                          size="sm"
                          onClick={handleStartCamera}
                          className="mt-4"
                        >
                          Retry Camera Access
                        </Button>
                      </>
                    ) : (
                      <>
                        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-signova-secondary/60 text-signova-accent">
                          <Camera className="h-6 w-6" />
                        </div>
                        <p className="font-display text-base font-semibold">
                          {isCameraInitializing
                            ? "Requesting Camera Permission..."
                            : "Camera is Ready"}
                        </p>
                        <p className="mt-1.5 max-w-sm text-xs text-signova-surface/75 leading-relaxed">
                          Click Start Camera below and grant webcam permission.
                          All video frames are processed locally in your browser.
                        </p>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Camera Controls Row */}
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex items-center gap-2.5">
                  {isCameraActive ? (
                    <Button
                      variant="destructive"
                      onClick={stopCamera}
                      className="gap-2"
                    >
                      <CameraOff className="h-4 w-4" />
                      Stop Camera
                    </Button>
                  ) : (
                    <Button
                      variant="accent"
                      onClick={handleStartCamera}
                      disabled={isCameraInitializing || !recognition.modelReady}
                      className="gap-2"
                    >
                      <Camera className="h-4 w-4" />
                      {isCameraInitializing
                        ? "Starting..."
                        : !recognition.modelReady
                          ? "Loading AI..."
                          : "Start Camera"}
                    </Button>
                  )}
                </div>

                <label className="flex items-center gap-2.5 text-sm cursor-pointer select-none">
                  {showLandmarks ? (
                    <Eye className="h-4 w-4 text-muted-foreground" />
                  ) : (
                    <EyeOff className="h-4 w-4 text-muted-foreground" />
                  )}
                  <span className="text-muted-foreground font-medium">
                    Landmark Overlay
                  </span>
                  <Switch
                    checked={showLandmarks}
                    onCheckedChange={setShowLandmarks}
                    aria-label="Toggle hand landmark overlay"
                  />
                </label>
              </div>

              {/* Camera Permission Guidance */}
              <div className="rounded-xl border border-border/70 bg-background/60 px-3.5 py-2.5 text-xs text-muted-foreground">
                <strong className="text-foreground">Tip:</strong> Position your
                hand clearly in front of the camera with even lighting and hold a
                sign steady for ~0.5s to confirm recognition.
              </div>
            </CardContent>
          </Card>

          {/* RIGHT PANEL: AI Recognition & Speech Output */}
          <Card className="lg:col-span-5 flex flex-col">
            <CardHeader className="border-b border-border/70 pb-4">
              <div className="flex items-center justify-between">
                <CardTitle>Recognition & Speech</CardTitle>
                <StatusBadge status={recognition.status} />
              </div>
              <CardDescription className="mt-1">
                Real-time gesture classification and Web Speech synthesis
              </CardDescription>
            </CardHeader>

            <CardContent className="p-5 space-y-5 flex-1 flex flex-col justify-between">
              {/* Recognized Word Display */}
              <div className="rounded-xl border border-border bg-background/70 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs font-mono text-muted-foreground">
                  <span>DETECTED GESTURE</span>
                  <span className="text-foreground font-medium">
                    {recognition.detectedGestureLabel}
                  </span>
                </div>

                <div className="border-t border-border/60 pt-3">
                  <p className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                    Recognized Word
                  </p>
                  <div className="mt-1 flex items-baseline justify-between gap-3">
                    <p
                      className={`font-display text-3xl font-extrabold tracking-tight ${
                        recognition.status === "gesture-recognized"
                          ? "text-foreground"
                          : "text-muted-foreground text-xl font-semibold"
                      }`}
                    >
                      {recognition.recognizedWord}
                    </p>
                    {recognition.lastAcceptedMapping && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          handleManualAddWord(
                            recognition.lastAcceptedMapping!.word
                          )
                        }
                        title="Add last recognized word to sentence"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Add
                      </Button>
                    )}
                  </div>
                </div>

                {/* Stability Hold Progress */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground">
                    <span>CONFIDENCE</span>
                    <span>
                      {confidencePct > 0 ? `${confidencePct}%` : "—"}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                    <div
                      className="h-full rounded-full bg-signova-accent transition-all duration-150"
                      style={{ width: `${confidencePct}%` }}
                    />
                  </div>
                </div>

                {recognition.stabilityProgress > 0 &&
                  recognition.stabilityProgress < 1 && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground">
                        <span>HOLDING STEADY...</span>
                        <span>
                          {Math.round(recognition.stabilityProgress * 100)}%
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary">
                        <div
                          className="h-full rounded-full bg-emerald-500 transition-all duration-75"
                          style={{
                            width: `${Math.round(
                              recognition.stabilityProgress * 100
                            )}%`,
                          }}
                        />
                      </div>
                    </div>
                  )}
              </div>

              {/* Speech Controls */}
              <div className="rounded-xl border border-border bg-background/70 p-4 space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-semibold">Speech Output</p>
                    <p className="text-xs text-muted-foreground">
                      Status:{" "}
                      <span className="font-medium text-foreground">
                        {!speechSupported
                          ? "Unavailable in browser"
                          : speechSettings.muted
                            ? "Muted"
                            : isSpeaking
                              ? "Speaking..."
                              : "Ready"}
                      </span>
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => speakText("Signova speech ready")}
                      disabled={!speechSupported || speechSettings.muted}
                      title="Test browser speech output"
                    >
                      Test Voice
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={handleSpeakAgain}
                      disabled={
                        !speechSupported ||
                        speechSettings.muted ||
                        !recognition.lastAcceptedMapping
                      }
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Speak Again
                    </Button>
                    <Button
                      size="sm"
                      variant={speechSettings.muted ? "destructive" : "secondary"}
                      onClick={handleToggleMute}
                      aria-label={
                        speechSettings.muted ? "Unmute speech" : "Mute speech"
                      }
                    >
                      {speechSettings.muted ? (
                        <>
                          <VolumeX className="h-3.5 w-3.5" />
                          Muted
                        </>
                      ) : (
                        <>
                          <Volume2 className="h-3.5 w-3.5" />
                          Mute
                        </>
                      )}
                    </Button>
                  </div>
                </div>

                {speechError && speechSupported && (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
                    <span>
                      Speech error: <strong>{speechError}</strong>. Check
                      browser audio permissions or verify{" "}
                      <code className="font-mono">espeak-ng</code> is installed.
                    </span>
                  </div>
                )}

                {/* Auto-speak toggle */}
                <div className="flex items-center justify-between border-t border-border/60 pt-3">
                  <span className="text-xs font-medium text-muted-foreground">
                    Auto-speak newly recognized words
                  </span>
                  <Switch
                    checked={speechSettings.autoSpeak}
                    onCheckedChange={(checked) =>
                      setSpeechSettings((prev) => ({
                        ...prev,
                        autoSpeak: checked,
                      }))
                    }
                    aria-label="Toggle automatic speech on recognition"
                  />
                </div>

                {/* Speech Speed */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-muted-foreground">
                      Speech Speed
                    </span>
                    <span className="font-mono text-foreground">
                      {speechSettings.rate.toFixed(1)}x
                    </span>
                  </div>
                  <Slider
                    min={0.6}
                    max={1.6}
                    step={0.1}
                    value={[speechSettings.rate]}
                    onValueChange={([val]) =>
                      setSpeechSettings((prev) => ({
                        ...prev,
                        rate: val ?? 1.0,
                      }))
                    }
                    aria-label="Speech speed"
                  />
                </div>

                {/* Voice Selector */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="voice-select"
                    className="block text-xs font-medium text-muted-foreground"
                  >
                    Voice ({voices.length > 0 ? `${voices.length} available` : "Default"})
                  </label>
                  <select
                    id="voice-select"
                    value={speechSettings.voiceURI}
                    onChange={(e) =>
                      setSpeechSettings((prev) => ({
                        ...prev,
                        voiceURI: e.target.value,
                      }))
                    }
                    className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    {voices.length === 0 ? (
                      <option value="">Local espeak-ng Fallback</option>
                    ) : (
                      voices.map((v) => (
                        <option key={v.voiceURI} value={v.voiceURI}>
                          {v.name} ({v.lang})
                        </option>
                      ))
                    )}
                  </select>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* BOTTOM PANEL: Sentence Builder + Recognition History */}
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Sentence Builder */}
          <Card className="lg:col-span-7">
            <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-border/70 pb-4">
              <div className="flex items-center gap-2">
                <MessageSquarePlus className="h-4 w-4 text-signova-accent" />
                <div>
                  <CardTitle>Sentence Builder</CardTitle>
                  <CardDescription className="mt-1">
                    Compose phrases from recognized signs or test manually
                  </CardDescription>
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                <span>Auto-add</span>
                <Switch
                  checked={autoAddToSentence}
                  onCheckedChange={setAutoAddToSentence}
                  aria-label="Automatically add recognized words to sentence"
                />
              </label>
            </CardHeader>

            <CardContent className="p-5 space-y-4">
              <div className="min-h-[84px] rounded-xl border border-border bg-background/70 p-4 flex flex-wrap items-center gap-2">
                {sentenceWords.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Recognized words will appear here. Hold a gesture or click a
                    word chip below to build a sentence.
                  </p>
                ) : (
                  sentenceWords.map((word, idx) => (
                    <Badge
                      key={`${word}-${idx}`}
                      variant="accent"
                      className="px-3 py-1 text-sm font-display font-semibold"
                    >
                      {word}
                    </Badge>
                  ))
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  variant="accent"
                  onClick={handleSpeakSentence}
                  disabled={
                    sentenceWords.length === 0 ||
                    speechSettings.muted ||
                    !speechSupported
                  }
                >
                  <Volume2 className="h-4 w-4" />
                  Speak Sentence
                </Button>
                <Button
                  variant="outline"
                  onClick={handleRemoveLastWord}
                  disabled={sentenceWords.length === 0}
                >
                  <Delete className="h-4 w-4" />
                  Remove Last
                </Button>
                <Button
                  variant="outline"
                  onClick={handleClearSentence}
                  disabled={sentenceWords.length === 0}
                >
                  <Trash2 className="h-4 w-4" />
                  Clear Sentence
                </Button>
              </div>

              {/* Manual Word Selection for Testing */}
              <div className="border-t border-border/70 pt-3">
                <p className="text-xs font-mono uppercase tracking-wider text-muted-foreground mb-2">
                  Manual Word Selection (Testing)
                </p>
                <div className="flex flex-wrap gap-2">
                  {SUPPORTED_DEMO_GESTURES_LIST.map((g) => (
                    <Button
                      key={g.modelGesture}
                      size="sm"
                      variant="secondary"
                      onClick={() => handleManualAddWord(g.word)}
                      className="text-xs"
                    >
                      + {g.word}
                    </Button>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Recognition History */}
          <Card className="lg:col-span-5 flex flex-col">
            <CardHeader className="flex-row items-center justify-between space-y-0 border-b border-border/70 pb-4">
              <div className="flex items-center gap-2">
                <History className="h-4 w-4 text-signova-accent" />
                <div>
                  <CardTitle>Recognition History</CardTitle>
                  <CardDescription className="mt-1">
                    Recent accepted gestures ({history.length})
                  </CardDescription>
                </div>
              </div>

              <Button
                size="sm"
                variant="ghost"
                onClick={() => setHistory([])}
                disabled={history.length === 0}
              >
                Clear History
              </Button>
            </CardHeader>

            <CardContent className="p-5 flex-1">
              {history.length === 0 ? (
                <div className="flex h-full min-h-[160px] items-center justify-center rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted-foreground">
                  No gestures accepted yet. Start the camera and hold a
                  supported sign to log detections.
                </div>
              ) : (
                <ul className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
                  {history.map((item) => (
                    <li
                      key={item.id}
                      className="flex items-center justify-between rounded-xl border border-border/70 bg-background/60 px-3.5 py-2.5 text-sm"
                    >
                      <div>
                        <span className="font-display font-semibold">
                          {item.word}
                        </span>
                        <span className="ml-2 text-xs text-muted-foreground">
                          ({item.gestureName})
                        </span>
                      </div>
                      <div className="flex items-center gap-3 text-xs font-mono text-muted-foreground">
                        <span>{Math.round(item.confidence * 100)}%</span>
                        <span>
                          {new Date(item.timestamp).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                            second: "2-digit",
                          })}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </section>
  );
}
