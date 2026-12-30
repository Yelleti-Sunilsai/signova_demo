import { useEffect, useMemo, useRef, useState } from "react";
import { RotateCcw, Repeat, Eye, Volume2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  getSignAnimation,
  type ArmPose,
  type AvatarKeyframe,
  type HandShape,
} from "@/config/signAnimations";

interface SignAvatarAnimatorProps {
  /** Single word or multi-word sentence to animate */
  words: string[];
  onSpeak?: (text: string) => void;
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function samplePose(keyframes: AvatarKeyframe[], progress: number): AvatarKeyframe {
  const clamped = Math.max(0, Math.min(1, progress));
  let prev = keyframes[0];
  let next = keyframes[keyframes.length - 1];

  for (let i = 0; i < keyframes.length - 1; i++) {
    if (clamped >= keyframes[i].t && clamped <= keyframes[i + 1].t) {
      prev = keyframes[i];
      next = keyframes[i + 1];
      break;
    }
  }

  const span = Math.max(1e-5, next.t - prev.t);
  const localT = easeInOutCubic((clamped - prev.t) / span);

  const interpArm = (a: ArmPose, b: ArmPose): ArmPose => ({
    x: lerp(a.x, b.x, localT),
    y: lerp(a.y, b.y, localT),
    z: lerp(a.z, b.z, localT),
    roll: lerp(a.roll, b.roll, localT),
    shape: localT < 0.5 ? a.shape : b.shape,
  });

  return {
    t: clamped,
    left: interpArm(prev.left, next.left),
    right: interpArm(prev.right, next.right),
    headTilt: lerp(prev.headTilt ?? 0, next.headTilt ?? 0, localT),
    headNod: lerp(prev.headNod ?? 0, next.headNod ?? 0, localT),
  };
}

function drawHand(
  ctx: CanvasRenderingContext2D,
  wx: number,
  wy: number,
  roll: number,
  shape: HandShape,
  isLeft: boolean,
  scale: number
) {
  ctx.save();
  ctx.translate(wx, wy);
  ctx.rotate(roll);
  if (isLeft) ctx.scale(-1, 1);

  const skin = "#f3c6a5";
  const stroke = "#c98e6b";

  // Palm
  ctx.fillStyle = skin;
  ctx.strokeStyle = stroke;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-8 * scale, -14 * scale, 16 * scale, 16 * scale, 5 * scale);
  ctx.fill();
  ctx.stroke();

  const fingerSpecs: Array<{
    dx: number;
    dy: number;
    len: number;
    angle: number;
    extended: boolean;
  }> = [
    // Thumb
    {
      dx: -8 * scale,
      dy: -4 * scale,
      len: 10 * scale,
      angle: shape === "thumbsUp" ? -0.35 : -0.85,
      extended:
        shape === "open" ||
        shape === "thumbsUp" ||
        shape === "flat" ||
        shape === "cup",
    },
    // Index
    {
      dx: -5.5 * scale,
      dy: -14 * scale,
      len: 13 * scale,
      angle: shape === "open" ? -0.15 : 0,
      extended:
        shape === "open" ||
        shape === "point" ||
        shape === "flat" ||
        shape === "cup" ||
        shape === "peace",
    },
    // Middle
    {
      dx: -1.5 * scale,
      dy: -15 * scale,
      len: 14.5 * scale,
      angle: shape === "open" ? -0.04 : shape === "peace" ? 0.14 : 0,
      extended:
        shape === "open" ||
        shape === "flat" ||
        shape === "cup" ||
        shape === "peace",
    },
    // Ring
    {
      dx: 2.5 * scale,
      dy: -14.5 * scale,
      len: 13 * scale,
      angle: shape === "open" ? 0.08 : 0,
      extended: shape === "open" || shape === "flat" || shape === "cup",
    },
    // Pinky
    {
      dx: 6 * scale,
      dy: -13 * scale,
      len: 10.5 * scale,
      angle: shape === "open" ? 0.2 : 0,
      extended: shape === "open" || shape === "flat" || shape === "cup",
    },
  ];

  ctx.lineCap = "round";
  for (const f of fingerSpecs) {
    const actualLen = f.extended ? f.len : f.len * 0.28;
    const ex = f.dx + Math.sin(f.angle) * actualLen;
    const ey = f.dy - Math.cos(f.angle) * actualLen;

    ctx.strokeStyle = stroke;
    ctx.lineWidth = 5.2 * scale;
    ctx.beginPath();
    ctx.moveTo(f.dx, f.dy);
    ctx.lineTo(ex, ey);
    ctx.stroke();

    ctx.strokeStyle = skin;
    ctx.lineWidth = 3.6 * scale;
    ctx.beginPath();
    ctx.moveTo(f.dx, f.dy);
    ctx.lineTo(ex, ey);
    ctx.stroke();
  }

  ctx.restore();
}

export function SignAvatarAnimator({ words, onSpeak }: SignAvatarAnimatorProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [repeat, setRepeat] = useState(true);
  const [slowSpeed, setSlowSpeed] = useState(false);
  const [sideView, setSideView] = useState(false);
  const [replayNonce, setReplayNonce] = useState(0);
  const [activeWordIdx, setActiveWordIdx] = useState(0);

  const specs = useMemo(
    () => (words.length > 0 ? words : ["Hello"]).map((w) => ({ word: w, ...getSignAnimation(w) })),
    [words]
  );

  useEffect(() => {
    setActiveWordIdx(0);
    setReplayNonce((n) => n + 1);
  }, [words]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let wordIdx = 0;
    let segmentStart = performance.now();
    const speedFactor = slowSpeed ? 0.5 : 1.0;

    const render = (now: number) => {
      const currentSpec = specs[wordIdx] ?? specs[0];
      const elapsed = (now - segmentStart) * speedFactor;
      let progress = elapsed / currentSpec.durationMs;

      if (progress >= 1) {
        if (wordIdx < specs.length - 1) {
          wordIdx += 1;
          setActiveWordIdx(wordIdx);
          segmentStart = now;
          progress = 0;
        } else if (repeat) {
          wordIdx = 0;
          setActiveWordIdx(0);
          segmentStart = now;
          progress = 0;
        } else {
          progress = 1;
        }
      }

      const pose = samplePose(currentSpec.keyframes, progress);
      const w = canvas.width;
      const h = canvas.height;

      // Warm terracotta backdrop matching Sanket Noor signer stage
      ctx.fillStyle = "#853329";
      ctx.fillRect(0, 0, w, h);

      // Subtle vignette
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.42, 40, w * 0.5, h * 0.5, w * 0.7);
      grad.addColorStop(0, "rgba(255,255,255,0.06)");
      grad.addColorStop(1, "rgba(0,0,0,0.28)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      const cx = w * 0.5;
      const torsoTopY = h * 0.36;
      const unit = h * 0.28;
      const viewYaw = sideView ? 0.55 : 1.0; // compress X when rotated to side view

      // Project 3D normalized arm coords into 2D canvas coords
      const project = (p: ArmPose) => ({
        x: cx + p.x * unit * viewYaw + (sideView ? p.z * unit * 0.65 : 0),
        y: torsoTopY + p.y * unit,
        scale: 1 + p.z * 0.28,
      });

      // Pants / lower torso
      ctx.fillStyle = "#efe9dd";
      ctx.beginPath();
      ctx.roundRect(cx - 42 * viewYaw, torsoTopY + 128, 84 * viewYaw, h - (torsoTopY + 120), 10);
      ctx.fill();

      // Sweater torso
      ctx.fillStyle = "#0e4d5c";
      ctx.beginPath();
      ctx.roundRect(cx - 48 * viewYaw, torsoTopY - 8, 96 * viewYaw, 145, 24);
      ctx.fill();

      // Neck & Head
      ctx.fillStyle = "#f3c6a5";
      ctx.fillRect(cx - 12, torsoTopY - 26, 24, 24);

      ctx.save();
      ctx.translate(cx, torsoTopY - 62 + (pose.headNod ?? 0) * 28);
      ctx.rotate(pose.headTilt ?? 0);

      // Hair back
      ctx.fillStyle = "#4b2c20";
      ctx.beginPath();
      ctx.ellipse(0, -4, 36, 44, 0, 0, Math.PI * 2);
      ctx.fill();

      // Face
      ctx.fillStyle = "#f3c6a5";
      ctx.beginPath();
      ctx.ellipse(sideView ? 6 : 0, 0, 29, 36, 0, 0, Math.PI * 2);
      ctx.fill();

      // Eyes & Smile
      const eyeOffsetX = sideView ? 12 : 0;
      ctx.fillStyle = "#2b1d17";
      ctx.beginPath();
      ctx.arc(-10 + eyeOffsetX, -4, 3.2, 0, Math.PI * 2);
      ctx.arc(10 + eyeOffsetX, -4, 3.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = "#b86b52";
      ctx.lineWidth = 2.2;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(eyeOffsetX, 10, 9, 0.15 * Math.PI, 0.85 * Math.PI);
      ctx.stroke();

      // Hair bangs
      ctx.fillStyle = "#4b2c20";
      ctx.beginPath();
      ctx.arc(0, -18, 30, Math.PI, 2 * Math.PI);
      ctx.fill();
      ctx.restore();

      // Draw both arms (shoulder -> elbow -> wrist -> hand)
      const drawArm = (
        shoulderX: number,
        shoulderY: number,
        arm: ArmPose,
        isLeft: boolean
      ) => {
        const wrist = project(arm);
        const elbowX = (shoulderX + wrist.x) * 0.5 + (isLeft ? -22 * viewYaw : 22 * viewYaw);
        const elbowY = Math.max(shoulderY + 28, (shoulderY + wrist.y) * 0.5 + 24);

        ctx.strokeStyle = "#0b3d4a";
        ctx.lineWidth = 17;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(shoulderX, shoulderY);
        ctx.lineTo(elbowX, elbowY);
        ctx.lineTo(wrist.x, wrist.y);
        ctx.stroke();

        drawHand(ctx, wrist.x, wrist.y, arm.roll, arm.shape, isLeft, wrist.scale);
      };

      const leftShoulderX = cx - 44 * viewYaw;
      const rightShoulderX = cx + 44 * viewYaw;
      const shoulderY = torsoTopY + 12;

      drawArm(leftShoulderX, shoulderY, pose.left, true);
      drawArm(rightShoulderX, shoulderY, pose.right, false);

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [specs, repeat, slowSpeed, sideView, replayNonce]);

  const activeSpec = specs[activeWordIdx] ?? specs[0];

  return (
    <div className="space-y-3">
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl border border-border bg-[#853329] shadow-sm">
        <canvas
          ref={canvasRef}
          width={640}
          height={480}
          className="h-full w-full object-cover"
        />

        {/* Active word pill when animating a sentence */}
        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 rounded-lg bg-black/55 px-2.5 py-1.5 backdrop-blur-sm">
            {specs.map((item, idx) => (
              <span
                key={`${item.word}-${idx}`}
                className={`rounded px-2 py-0.5 text-xs font-medium transition-colors ${
                  idx === activeWordIdx
                    ? "bg-signova-accent text-signova-bg font-bold"
                    : "text-white/75"
                }`}
              >
                {item.word}
              </span>
            ))}
          </div>
          {onSpeak && (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => onSpeak(specs.map((s) => s.word).join(" "))}
              className="h-8 gap-1.5 bg-black/60 text-white hover:bg-black/80 border-white/15"
            >
              <Volume2 className="h-3.5 w-3.5" />
              Hear
            </Button>
          )}
        </div>
      </div>

      {/* Playback controls matching Sanket Practice layout */}
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setActiveWordIdx(0);
            setReplayNonce((n) => n + 1);
          }}
          title="Replay animation"
          className="rounded-full"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </Button>

        <Button
          size="sm"
          variant={repeat ? "accent" : "outline"}
          onClick={() => setRepeat((r) => !r)}
          className="rounded-full gap-1.5"
        >
          <Repeat className="h-3.5 w-3.5" />
          Repeat
        </Button>

        <Button
          size="sm"
          variant={slowSpeed ? "accent" : "outline"}
          onClick={() => setSlowSpeed((s) => !s)}
          className="rounded-full font-mono text-xs"
        >
          {slowSpeed ? "0.5x" : "1.0x"}
        </Button>

        <Button
          size="sm"
          variant={sideView ? "accent" : "outline"}
          onClick={() => setSideView((v) => !v)}
          className="rounded-full gap-1.5"
        >
          <Eye className="h-3.5 w-3.5" />
          {sideView ? "Side" : "Front"}
        </Button>
      </div>

      <p className="text-center text-xs text-muted-foreground">
        {activeSpec.description}
      </p>
    </div>
  );
}
