import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  Hand,
  Search,
  Sparkles,
  Volume2,
  XCircle,
} from "lucide-react";
import { SignAvatarAnimator } from "@/components/SignAvatarAnimator";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { cleanSignLabel, ISL_CLASSES } from "@/config/gestures";
import { useWebcam } from "@/hooks/useWebcam";
import type { SignPrediction } from "@/services/sanketClassifier";
import type { FrameArrays } from "@/services/sanketLandmarks";
import { SanketSignRecognizer } from "@/services/sanketRecognizer";
import { speechService } from "@/services/speechService";
import { clearOverlayCanvas, drawHandLandmarks } from "@/utils/handOverlay";

interface PracticePageProps {
  slug: string | null;
  sentenceQuery: string | null;
  onNavigatePractice: (
    slug: string | null,
    sentenceQuery?: string | null
  ) => void;
  onBackToTranslator: () => void;
}

interface SignCatalogItem {
  slug: string;
  label: string;
  name: string;
}

interface SignEndpointData {
  mode: "sign" | "sentence";
  slug: string;
  title: string;
  words: string[];
}

type CheckPhase =
  | { kind: "idle" }
  | { kind: "countdown"; label: string }
  | { kind: "recording"; secondsLeft: number }
  | { kind: "analyzing" }
  | {
      kind: "result";
      matched: boolean;
      top5: SignPrediction[];
      error?: string;
    };

const POPULAR_SIGNS = [
  "Hello",
  "How are you",
  "Thank you",
  "Good Morning",
  "Alright",
  "happy",
  "I",
  "you",
];

function toSignSlug(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function buildLocalCatalog(): SignCatalogItem[] {
  const seen = new Set<string>();
  const list: SignCatalogItem[] = [];
  for (const label of ISL_CLASSES) {
    const name = cleanSignLabel(label);
    const slug = toSignSlug(name);
    if (!slug || seen.has(slug)) continue;
    seen.add(slug);
    list.push({ slug, label, name });
  }
  return list;
}

export function PracticePage({
  slug,
  sentenceQuery,
  onNavigatePractice,
  onBackToTranslator,
}: PracticePageProps) {
  const fallbackCatalog = useMemo(() => buildLocalCatalog(), []);
  const [catalog, setCatalog] = useState<SignCatalogItem[]>(fallbackCatalog);
  const [activeSign, setActiveSign] = useState<SignEndpointData | null>(null);
  const [apiLoading, setApiLoading] = useState(false);

  const [sentenceDraft, setSentenceDraft] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  // Load full catalog from GET /api/signs
  useEffect(() => {
    let cancelled = false;
    fetch("/api/signs")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && data?.signs?.length) {
          setCatalog(data.signs);
        }
      })
      .catch(() => {
        // Keep local fallback catalog
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // Load specific sign/sentence from GET /api/signs/:slug or /api/signs/sentence?q=...
  useEffect(() => {
    if (!slug) {
      setActiveSign(null);
      return;
    }

    let cancelled = false;
    setApiLoading(true);
    setCheckPhase({ kind: "idle" });

    const endpoint =
      slug === "sentence"
        ? `/api/signs/sentence?q=${encodeURIComponent(sentenceQuery || "")}`
        : `/api/signs/${encodeURIComponent(slug)}`;

    fetch(endpoint)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: SignEndpointData | null) => {
        if (cancelled) return;
        if (data && Array.isArray(data.words) && data.words.length > 0) {
          setActiveSign(data);
        } else {
          // Local fallback if endpoint unavailable
          if (slug === "sentence") {
            const title = (sentenceQuery || "Hello").trim();
            setActiveSign({
              mode: "sentence",
              slug: "sentence",
              title,
              words: title.split(/\s+/).filter(Boolean),
            });
          } else {
            const found = fallbackCatalog.find((c) => c.slug === slug);
            const title = found?.name ?? slug.replace(/-/g, " ");
            setActiveSign({
              mode: "sign",
              slug,
              title,
              words: [title],
            });
          }
        }
      })
      .catch(() => {
        if (cancelled) return;
        const found = fallbackCatalog.find((c) => c.slug === slug);
        const title =
          slug === "sentence"
            ? (sentenceQuery || "Hello").trim()
            : found?.name ?? slug.replace(/-/g, " ");
        setActiveSign({
          mode: slug === "sentence" ? "sentence" : "sign",
          slug,
          title,
          words:
            slug === "sentence"
              ? title.split(/\s+/).filter(Boolean)
              : [title],
        });
      })
      .finally(() => {
        if (!cancelled) setApiLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug, sentenceQuery, fallbackCatalog]);

  const {
    videoRef,
    isActive: isCameraActive,
    isInitializing: isCameraInitializing,
    error: cameraError,
    errorMessage: cameraErrorMessage,
    startCamera,
    stopCamera,
  } = useWebcam();

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const recognizerRef = useRef<SanketSignRecognizer | null>(null);

  const [modelReady, setModelReady] = useState(false);
  const [modelError, setModelError] = useState<string | null>(null);
  const [handsCount, setHandsCount] = useState(0);
  const [checkPhase, setCheckPhase] = useState<CheckPhase>({ kind: "idle" });

  // Recording state refs for 3-second 5fps capture
  const isRecordingRef = useRef(false);
  const capturedFramesRef = useRef<FrameArrays[]>([]);
  const lastSampleMsRef = useRef(0);
  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  }, []);

  // Initialize Pose + Hand + Sanket ONNX models
  useEffect(() => {
    let cancelled = false;
    const recognizer = recognizerRef.current ?? new SanketSignRecognizer();
    recognizerRef.current = recognizer;

    recognizer
      .initialize()
      .then(() => {
        if (!cancelled) {
          setModelReady(true);
          setModelError(null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setModelError(
            err instanceof Error ? err.message : "Failed to initialize AI models."
          );
        }
      });

    return () => {
      cancelled = true;
      clearTimers();
      recognizer.dispose();
      recognizerRef.current = null;
    };
  }, [clearTimers]);

  // Live Pose + Hand overlay loop when camera is active
  useEffect(() => {
    if (!isCameraActive || !modelReady || !slug) {
      clearOverlayCanvas(canvasRef.current);
      setHandsCount(0);
      return;
    }

    let cancelled = false;
    let rafId = 0;
    let lastFrameMs = 0;
    let lastVideoTime = -1;

    const tick = (now: number) => {
      if (cancelled) return;
      rafId = requestAnimationFrame(tick);

      if (now - lastFrameMs < 55) return; // ~18 fps overlay

      const video = videoRef.current;
      const canvas = canvasRef.current;
      const recognizer = recognizerRef.current;
      if (!video || !recognizer || video.readyState < 2 || video.videoWidth === 0) {
        return;
      }
      if (video.currentTime === lastVideoTime) return;
      lastVideoTime = video.currentTime;
      lastFrameMs = now;

      if (
        canvas &&
        (canvas.width !== video.videoWidth || canvas.height !== video.videoHeight)
      ) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
      }

      const detection = recognizer.detectFrame(video, now);
      setHandsCount(detection.hands.length);

      drawHandLandmarks(canvas, detection.hands, {
        mirrored: true,
        recognized: isRecordingRef.current,
        poseLandmarks: detection.poseLandmarks,
      });

      if (isRecordingRef.current && now - lastSampleMsRef.current >= 200) {
        lastSampleMsRef.current = now;
        capturedFramesRef.current.push(detection.frameArrays);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [isCameraActive, modelReady, slug, videoRef]);

  const speak = useCallback((text: string) => {
    speechService.unlock();
    speechService.speak(text, {
      muted: false,
      rate: 1.0,
      voiceURI: "",
      language: "en-US",
    });
  }, []);

  const practiceWords = activeSign?.words ?? ["Hello"];
  const practiceTitle = activeSign?.title ?? "Loading...";

  const startThreeSecondCheck = () => {
    if (!isCameraActive || !modelReady || !activeSign) return;
    clearTimers();
    speechService.unlock();

    const steps = ["Get ready", "3", "2", "1"];
    setCheckPhase({ kind: "countdown", label: steps[0] });

    steps.slice(1).forEach((label, idx) => {
      const t = window.setTimeout(() => {
        setCheckPhase({ kind: "countdown", label });
      }, (idx + 1) * 850);
      timersRef.current.push(t);
    });

    const startRecId = window.setTimeout(() => {
      capturedFramesRef.current = [];
      lastSampleMsRef.current = 0;
      isRecordingRef.current = true;
      setCheckPhase({ kind: "recording", secondsLeft: 3 });

      for (let s = 1; s <= 2; s++) {
        const secId = window.setTimeout(() => {
          setCheckPhase({ kind: "recording", secondsLeft: 3 - s });
        }, s * 1000);
        timersRef.current.push(secId);
      }

      const finishId = window.setTimeout(async () => {
        isRecordingRef.current = false;
        setCheckPhase({ kind: "analyzing" });

        const recognizer = recognizerRef.current;
        const frames = capturedFramesRef.current;
        if (!recognizer || frames.length === 0) {
          setCheckPhase({
            kind: "result",
            matched: false,
            top5: [],
            error: "No frames captured. Please keep your upper body & hands in view.",
          });
          return;
        }

        try {
          const res = await recognizer.classifyFrames(frames);
          if (!res) {
            setCheckPhase({
              kind: "result",
              matched: false,
              top5: [],
              error: "Could not detect both shoulders. Step back slightly so shoulders & hands are visible.",
            });
            return;
          }

          const targetLower = practiceWords[0].toLowerCase();
          const matched = res.top5
            .slice(0, 3)
            .some((p) => p.name.toLowerCase() === targetLower);

          setCheckPhase({
            kind: "result",
            matched,
            top5: res.top5,
          });

          if (matched) {
            speak(`Great job! ${practiceWords[0]}`);
          } else if (res.top5[0]) {
            speak(`Detected ${res.top5[0].name}`);
          }
        } catch (err) {
          setCheckPhase({
            kind: "result",
            matched: false,
            top5: [],
            error: err instanceof Error ? err.message : "Classification failed",
          });
        }
      }, 3100);
      timersRef.current.push(finishId);
    }, steps.length * 850);

    timersRef.current.push(startRecId);
  };

  const filteredSigns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter((item) => item.name.toLowerCase().includes(q));
  }, [catalog, searchQuery]);

  const handlePracticeSentence = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sentenceDraft.trim();
    if (!cleaned) return;
    onNavigatePractice("sentence", cleaned);
  };

  // 1. /practice -> Hub / All Signs & Sentence Picker
  if (!slug) {
    return (
      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <Badge variant="outline" className="font-mono text-[11px] mb-2">
              /practice · {catalog.length} ISL Signs
            </Badge>
            <h1 className="font-display text-3xl font-bold tracking-tight">
              Practice Indian Sign Language
            </h1>
            <p className="text-sm text-muted-foreground mt-1">
              Choose any word below or type a sentence to open its dedicated animator & webcam practice page.
            </p>
          </div>
          <Button variant="outline" onClick={onBackToTranslator}>
            Live Translator
          </Button>
        </div>

        {/* Custom Sentence Input -> opens /practice/sentence?q=... */}
        <form
          onSubmit={handlePracticeSentence}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="text"
            value={sentenceDraft}
            onChange={(e) => setSentenceDraft(e.target.value)}
            placeholder="Type a sentence to practice (e.g. Hello Thank you)..."
            className="flex-1 rounded-xl border border-input bg-background px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
          <Button type="submit" variant="accent" className="gap-2">
            <Sparkles className="h-4 w-4" />
            Practice Sentence
          </Button>
        </form>

        {/* Popular Signs */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-mono uppercase tracking-wider text-muted-foreground">
            Popular:
          </span>
          {POPULAR_SIGNS.map((sign) => (
            <Button
              key={sign}
              size="sm"
              variant="secondary"
              onClick={() => onNavigatePractice(toSignSlug(sign))}
              className="text-xs rounded-full"
            >
              {sign}
            </Button>
          ))}
        </div>

        {/* Search Signs */}
        <div className="relative">
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search ${catalog.length} ISL signs...`}
            className="w-full rounded-xl border border-input bg-background pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {filteredSigns.map((item) => (
            <a
              key={item.slug}
              href={`/practice/${item.slug}`}
              onClick={(e) => {
                e.preventDefault();
                onNavigatePractice(item.slug);
              }}
              className="rounded-xl border border-border bg-card px-3.5 py-2.5 text-left text-sm font-medium transition-colors hover:border-signova-accent hover:bg-secondary/70"
            >
              {item.name}
            </a>
          ))}
        </div>
      </section>
    );
  }

  // 2. /practice/:slug or /practice/sentence?q=... -> Dedicated Sign / Sentence Page
  return (
    <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <a
            href="/practice"
            onClick={(e) => {
              e.preventDefault();
              onNavigatePractice(null);
            }}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            All signs
          </a>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight">
              {apiLoading ? "Loading..." : practiceTitle}
            </h1>
            <Button
              size="sm"
              variant="outline"
              onClick={() => speak(practiceTitle)}
              className="rounded-full gap-1.5"
            >
              <Volume2 className="h-3.5 w-3.5" />
              Speak
            </Button>
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="font-mono text-[11px]">
              /api/signs/{slug}
            </Badge>
            {practiceWords.length > 1 && (
              <Badge variant="accent" className="font-mono text-[11px]">
                Sentence Mode ({practiceWords.length} words)
              </Badge>
            )}
          </div>
        </div>

        {/* Quick sign switcher */}
        <div className="flex flex-wrap gap-1.5">
          {POPULAR_SIGNS.map((sign) => {
            const targetSlug = toSignSlug(sign);
            return (
              <Button
                key={sign}
                size="sm"
                variant={slug === targetSlug ? "accent" : "secondary"}
                onClick={() => onNavigatePractice(targetSlug)}
                className="text-xs rounded-full"
              >
                {sign}
              </Button>
            );
          })}
        </div>
      </div>

      {/* Main Two-Column Stage: Copy the avatar | You */}
      <div className="grid gap-6 lg:grid-cols-2 items-start">
        <div className="space-y-3">
          <h2 className="font-display text-lg font-bold tracking-tight">
            Copy the avatar
          </h2>
          <SignAvatarAnimator words={practiceWords} onSpeak={speak} />
        </div>

        <div className="space-y-3">
          <h2 className="font-display text-lg font-bold tracking-tight">You</h2>

          {!isCameraActive ? (
            <Card className="border-border bg-signova-bg text-signova-surface">
              <CardContent className="p-6 sm:p-8 space-y-4">
                <h3 className="font-display text-xl font-bold">
                  Signova needs your camera
                </h3>
                <p className="text-sm text-signova-surface/80 leading-relaxed">
                  To check your sign, Signova tracks your pose and hands through
                  your webcam for 3 seconds. Everything runs locally in your
                  browser — no video is uploaded.
                </p>
                {cameraError && (
                  <p className="rounded-lg bg-destructive/20 px-3 py-2 text-xs text-red-200">
                    {cameraErrorMessage}
                  </p>
                )}
                {modelError && (
                  <p className="rounded-lg bg-destructive/20 px-3 py-2 text-xs text-red-200">
                    {modelError}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <Button
                    variant="accent"
                    onClick={() => {
                      speechService.unlock();
                      void startCamera();
                    }}
                    disabled={isCameraInitializing || !modelReady}
                    className="gap-2"
                  >
                    <Camera className="h-4 w-4" />
                    {isCameraInitializing
                      ? "Starting camera..."
                      : !modelReady
                        ? "Loading AI models..."
                        : "Turn on camera"}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => onNavigatePractice(null)}
                    className="border-signova-secondary text-signova-surface hover:bg-signova-secondary/40"
                  >
                    Browse all signs
                  </Button>
                </div>
              </CardContent>
            </Card>
          ) : (
            <div className="space-y-3">
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-border bg-signova-bg">
                <video
                  ref={videoRef}
                  playsInline
                  muted
                  className="h-full w-full object-cover -scale-x-100"
                />
                <canvas
                  ref={canvasRef}
                  className="pointer-events-none absolute inset-0 h-full w-full object-cover"
                />

                <div className="absolute top-3 left-3 flex items-center gap-2 rounded-lg bg-black/70 px-3 py-1.5 text-xs font-mono text-white backdrop-blur-sm">
                  <Hand className="h-3.5 w-3.5 text-signova-accent" />
                  <span>
                    {handsCount === 0
                      ? "0 Hands"
                      : handsCount === 1
                        ? "1 Hand"
                        : `${handsCount} Hands`}
                  </span>
                </div>

                {checkPhase.kind === "countdown" && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/40 backdrop-blur-[1px]">
                    <span className="font-display text-5xl font-extrabold text-white drop-shadow">
                      {checkPhase.label}
                    </span>
                  </div>
                )}

                {checkPhase.kind === "recording" && (
                  <div className="absolute top-3 right-3 flex items-center gap-2 rounded-full bg-red-600/90 px-3 py-1 text-xs font-mono font-semibold text-white">
                    <span className="h-2 w-2 rounded-full bg-white animate-pulse" />
                    Recording {checkPhase.secondsLeft}s
                  </div>
                )}

                {checkPhase.kind === "analyzing" && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/45">
                    <span className="rounded-xl bg-black/75 px-4 py-2 text-sm font-mono text-white">
                      Checking sign with Sanket ONNX...
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  variant="accent"
                  onClick={startThreeSecondCheck}
                  disabled={
                    checkPhase.kind === "countdown" ||
                    checkPhase.kind === "recording" ||
                    checkPhase.kind === "analyzing"
                  }
                  className="gap-2"
                >
                  <Sparkles className="h-4 w-4" />
                  Check My Sign (3s)
                </Button>
                <Button
                  variant="outline"
                  onClick={() => {
                    clearTimers();
                    isRecordingRef.current = false;
                    setCheckPhase({ kind: "idle" });
                    stopCamera();
                  }}
                  className="gap-2"
                >
                  <CameraOff className="h-4 w-4" />
                  Turn off camera
                </Button>
              </div>

              {checkPhase.kind === "result" && (
                <Card
                  className={
                    checkPhase.matched
                      ? "border-emerald-500/50 bg-emerald-500/10"
                      : "border-border bg-card"
                  }
                >
                  <CardContent className="p-4 space-y-2.5">
                    {checkPhase.error ? (
                      <div className="flex items-start gap-2 text-sm text-destructive">
                        <XCircle className="h-4 w-4 mt-0.5 shrink-0" />
                        <span>{checkPhase.error}</span>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2 font-display font-bold">
                          {checkPhase.matched ? (
                            <>
                              <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                              <span>
                                Nice! Matched "{practiceWords[0]}"
                              </span>
                            </>
                          ) : (
                            <>
                              <XCircle className="h-5 w-5 text-amber-500" />
                              <span>
                                Closest match: "{checkPhase.top5[0]?.name ?? "None"}"
                              </span>
                            </>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {checkPhase.top5.slice(0, 3).map((pred) => (
                            <Badge
                              key={pred.label}
                              variant={
                                pred.name.toLowerCase() ===
                                practiceWords[0].toLowerCase()
                                  ? "accent"
                                  : "secondary"
                              }
                              className="font-mono text-xs"
                            >
                              {pred.name} ({Math.round(pred.probability * 100)}%)
                            </Badge>
                          ))}
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
