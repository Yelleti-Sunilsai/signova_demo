import { ArrowDownRight, Cpu, Volume2, Video } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface HeroSectionProps {
  onStartTranslating: () => void;
}

export function HeroSection({ onStartTranslating }: HeroSectionProps) {
  return (
    <section
      id="home"
      className="relative overflow-hidden border-b border-border/70 py-14 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid items-center gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7 space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="accent">
                <Cpu className="h-3.5 w-3.5" />
                Browser-Based Computer Vision
              </Badge>
              <Badge variant="outline">Wearable Glove Web Prototype</Badge>
            </div>

            <h1 className="font-display text-4xl font-extrabold tracking-tight sm:text-5xl lg:text-6xl leading-[1.08]">
              Breaking Barriers.{" "}
              <span className="text-muted-foreground">Connecting People.</span>
            </h1>

            <p className="max-w-2xl text-base sm:text-lg text-muted-foreground leading-relaxed">
              Transform hand gestures into spoken words with real-time
              AI-powered sign recognition. SIGNOVA runs MediaPipe hand landmark
              tracking and Web Speech synthesis directly in your browser—no
              external servers required.
            </p>

            <div className="flex flex-wrap items-center gap-4 pt-1">
              <Button
                size="lg"
                variant="accent"
                onClick={onStartTranslating}
                className="gap-2"
              >
                Start Translating
                <ArrowDownRight className="h-4 w-4" />
              </Button>
              <Button asChild size="lg" variant="outline">
                <a href="#how-it-works">Explore Pipeline</a>
              </Button>
            </div>

            <div className="grid grid-cols-3 gap-4 pt-4 max-w-lg border-t border-border/70">
              <div>
                <p className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
                  Landmarks
                </p>
                <p className="font-display text-lg font-semibold mt-0.5">
                  21-Point
                </p>
              </div>
              <div>
                <p className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
                  Processing
                </p>
                <p className="font-display text-lg font-semibold mt-0.5">
                  100% Local
                </p>
              </div>
              <div>
                <p className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
                  Output
                </p>
                <p className="font-display text-lg font-semibold mt-0.5">
                  Text + Voice
                </p>
              </div>
            </div>
          </div>

          {/* Clean architectural SVG hand-landmark + speech illustration */}
          <div className="lg:col-span-5">
            <div className="relative mx-auto max-w-md rounded-2xl border border-border bg-card p-6 shadow-sm">
              <div className="flex items-center justify-between border-b border-border/70 pb-3 mb-4">
                <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground">
                  <Video className="h-3.5 w-3.5 text-signova-accent" />
                  <span>HAND_TRACKING_PREVIEW</span>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs font-mono text-muted-foreground">
                  <span className="h-2 w-2 rounded-full bg-signova-accent" />
                  REAL-TIME
                </span>
              </div>

              <div className="relative flex items-center justify-center rounded-xl bg-signova-bg py-8 px-4 border border-signova-secondary/50">
                <svg
                  viewBox="0 0 260 220"
                  className="w-full max-w-[240px] text-signova-surface"
                  fill="none"
                  aria-label="Hand landmark skeleton diagram"
                >
                  {/* Subtle grid */}
                  <path
                    d="M20 55H240M20 110H240M20 165H240M70 15V205M130 15V205M190 15V205"
                    stroke="#454E48"
                    strokeWidth="0.6"
                    strokeDasharray="3 3"
                  />

                  {/* Hand skeleton connections */}
                  <g stroke="#A8B5A0" strokeWidth="2" strokeLinecap="round">
                    {/* Wrist to palm */}
                    <line x1="130" y1="185" x2="90" y2="145" />
                    <line x1="130" y1="185" x2="104" y2="115" />
                    <line x1="130" y1="185" x2="128" y2="108" />
                    <line x1="130" y1="185" x2="152" y2="114" />
                    <line x1="130" y1="185" x2="174" y2="126" />
                    {/* Palm arch */}
                    <line x1="104" y1="115" x2="128" y2="108" />
                    <line x1="128" y1="108" x2="152" y2="114" />
                    <line x1="152" y1="114" x2="174" y2="126" />
                    {/* Thumb */}
                    <line x1="90" y1="145" x2="68" y2="126" />
                    <line x1="68" y1="126" x2="54" y2="106" />
                    {/* Index */}
                    <line x1="104" y1="115" x2="98" y2="84" />
                    <line x1="98" y1="84" x2="94" y2="56" />
                    <line x1="94" y1="56" x2="92" y2="38" />
                    {/* Middle */}
                    <line x1="128" y1="108" x2="128" y2="74" />
                    <line x1="128" y1="74" x2="128" y2="46" />
                    <line x1="128" y1="46" x2="128" y2="26" />
                    {/* Ring */}
                    <line x1="152" y1="114" x2="156" y2="82" />
                    <line x1="156" y1="82" x2="160" y2="54" />
                    <line x1="160" y1="54" x2="162" y2="36" />
                    {/* Pinky */}
                    <line x1="174" y1="126" x2="184" y2="100" />
                    <line x1="184" y1="100" x2="192" y2="78" />
                    <line x1="192" y1="78" x2="198" y2="62" />
                  </g>

                  {/* Landmark nodes */}
                  {[
                    [130, 185],
                    [90, 145],
                    [68, 126],
                    [54, 106],
                    [104, 115],
                    [98, 84],
                    [94, 56],
                    [92, 38],
                    [128, 108],
                    [128, 74],
                    [128, 46],
                    [128, 26],
                    [152, 114],
                    [156, 82],
                    [160, 54],
                    [162, 36],
                    [174, 126],
                    [184, 100],
                    [192, 78],
                    [198, 62],
                  ].map(([cx, cy], idx) => (
                    <circle
                      key={idx}
                      cx={cx}
                      cy={cy}
                      r={idx === 0 || [3, 7, 11, 15, 19].includes(idx) ? 4.2 : 3}
                      fill="#F2F0E9"
                      stroke="#202522"
                      strokeWidth="1.5"
                    />
                  ))}
                </svg>
              </div>

              <div className="mt-4 flex items-center justify-between rounded-xl border border-border/70 bg-background/60 px-4 py-3">
                <div>
                  <p className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                    Mapped Output
                  </p>
                  <p className="font-display text-lg font-bold tracking-tight">
                    Open Palm → HELLO
                  </p>
                </div>
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-signova-accent/25 text-foreground">
                  <Volume2 className="h-4 w-4" />
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
