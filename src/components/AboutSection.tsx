import { Bluetooth, Cpu, Globe, Layers, MessageCircle } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";

const EXPANSION_ROADMAP = [
  {
    icon: Cpu,
    title: "Custom ISL Model Integration",
    description:
      "Swap MediaPipe's 7-gesture demo model for a custom TensorFlow.js or ONNX Indian Sign Language classifier via the GestureRecognizerAdapter interface.",
  },
  {
    icon: Layers,
    title: "Temporal Dynamic Signs",
    description:
      "Extend landmark sequences with LSTM/Transformer temporal windows to recognize motion-based signs and continuous phrases.",
  },
  {
    icon: Bluetooth,
    title: "Wearable Glove Hardware",
    description:
      "Connect the physical SIGNOVA flex-sensor & IMU glove over Web Bluetooth to stream sensor telemetry into the same translation UI.",
  },
  {
    icon: Globe,
    title: "Multilingual Speech Output",
    description:
      "Expand the Web Speech service with regional Indian languages and selectable voices for inclusive community communication.",
  },
  {
    icon: MessageCircle,
    title: "Two-Way Communication",
    description:
      "Pair sign-to-speech with browser speech-to-text captions so hearing and deaf users can converse seamlessly.",
  },
];

export function AboutSection() {
  return (
    <section
      id="about"
      className="border-t border-border/70 py-14 sm:py-20 bg-card/40"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-10">
        <div className="grid gap-8 lg:grid-cols-12 items-start">
          <div className="lg:col-span-5 space-y-3">
            <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
              About SIGNOVA
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
              From Wearable Hardware to Accessible Web AI
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">
              SIGNOVA is an engineering initiative focused on bridging
              communication gaps for speech- and hearing-impaired individuals.
              While our core hardware system uses an intelligent sensor-equipped
              glove, this webcam prototype demonstrates the real-time
              recognition, sentence composition, and speech synthesis workflow
              using only a standard laptop camera.
            </p>
          </div>

          <div className="lg:col-span-7 grid gap-4 sm:grid-cols-2">
            {EXPANSION_ROADMAP.map((item) => {
              const Icon = item.icon;
              return (
                <Card key={item.title}>
                  <CardContent className="p-5 space-y-2">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-signova-accent/20 text-foreground">
                      <Icon className="h-4 w-4" />
                    </div>
                    <h3 className="font-display text-base font-semibold">
                      {item.title}
                    </h3>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {item.description}
                    </p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
