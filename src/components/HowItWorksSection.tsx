import { ArrowRight, Info } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { ISL_CLASSES, QUICK_TEST_SIGNS } from "@/config/gestures";

const PIPELINE_STEPS = [
  {
    step: "01",
    title: "Live Video Capture",
    detail: "WebRTC getUserMedia streams your front-facing webcam locally.",
  },
  {
    step: "02",
    title: "Pose & Hand Landmarks",
    detail:
      "MediaPipe Pose + Hand Landmarkers extract 75 3D coordinates (33 pose + 2×21 hands).",
  },
  {
    step: "03",
    title: "ONNX Transformer",
    detail:
      "Shoulder-normalized 5 fps sequences are classified across 262 ISL signs in a Web Worker.",
  },
  {
    step: "04",
    title: "Text & Speech",
    detail: "Mapped words update the sentence builder and Web Speech API.",
  },
];

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      className="border-t border-border/70 py-14 sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-12">
        <div className="max-w-2xl">
          <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
            Architecture & Demo Vocabulary
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight mt-1">
            How the Browser Pipeline Works
          </h2>
          <p className="mt-2 text-sm sm:text-base text-muted-foreground">
            SIGNOVA processes every frame locally in WebAssembly/WebGL without
            sending video to any external backend.
          </p>
        </div>

        {/* 4-Step Pipeline */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {PIPELINE_STEPS.map((item, idx) => (
            <Card key={item.step} className="relative">
              <CardContent className="p-5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold text-signova-accent">
                    STEP {item.step}
                  </span>
                  {idx < PIPELINE_STEPS.length - 1 && (
                    <ArrowRight className="hidden lg:block h-4 w-4 text-muted-foreground" />
                  )}
                </div>
                <h3 className="font-display text-base font-semibold">
                  {item.title}
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  {item.detail}
                </p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Demo Gesture Mapping Table */}
        <div className="space-y-4">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h3 className="font-display text-xl font-bold tracking-tight">
                Sample Supported ISL Signs
              </h3>
              <p className="text-sm text-muted-foreground">
                Showing {QUICK_TEST_SIGNS.length} of {ISL_CLASSES.length} signs
                from{" "}
                <code className="font-mono text-xs bg-secondary px-1.5 py-0.5 rounded">
                  src/config/classes.json
                </code>
              </p>
            </div>
            <Badge variant="accent" className="w-fit gap-1.5">
              <Info className="h-3.5 w-3.5" />
              {ISL_CLASSES.length} ISL Signs (Sanket ONNX)
            </Badge>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {QUICK_TEST_SIGNS.map((gesture) => (
              <Card key={gesture.modelGesture}>
                <CardContent className="p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-mono text-muted-foreground">
                      {gesture.displayName}
                    </span>
                    <Badge variant="accent" className="font-display font-bold">
                      {gesture.word}
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    {gesture.howToSign}
                  </p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
