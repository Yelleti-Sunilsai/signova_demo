import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Hand,
  Loader2,
  Sparkles,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import type { SystemStatus } from "@/types/recognition";

interface StatusBadgeProps {
  status: SystemStatus;
}

const STATUS_META: Record<
  SystemStatus,
  {
    label: string;
    variant: "default" | "secondary" | "accent" | "success" | "warning" | "destructive" | "outline";
    icon: "loader" | "camera" | "hand" | "check" | "warn" | "sparkle";
  }
> = {
  idle: { label: "AI Ready", variant: "outline", icon: "sparkle" },
  "ai-loading": { label: "AI Model Loading", variant: "warning", icon: "loader" },
  "ai-ready": { label: "AI Ready", variant: "accent", icon: "sparkle" },
  "camera-initializing": {
    label: "Camera Initializing",
    variant: "warning",
    icon: "loader",
  },
  "camera-active": { label: "Camera Active", variant: "accent", icon: "camera" },
  "no-hand": { label: "No Hand Detected", variant: "secondary", icon: "hand" },
  "detecting-hands": {
    label: "Detecting Hands",
    variant: "accent",
    icon: "hand",
  },
  "low-confidence": {
    label: "Low Confidence",
    variant: "warning",
    icon: "warn",
  },
  "gesture-recognized": {
    label: "Gesture Recognized",
    variant: "success",
    icon: "check",
  },
  "camera-error": {
    label: "Camera Error",
    variant: "destructive",
    icon: "warn",
  },
};

export function StatusBadge({ status }: StatusBadgeProps) {
  const meta = STATUS_META[status];

  const renderIcon = () => {
    switch (meta.icon) {
      case "loader":
        return <Loader2 className="h-3.5 w-3.5 animate-spin" />;
      case "camera":
        return <Camera className="h-3.5 w-3.5" />;
      case "hand":
        return <Hand className="h-3.5 w-3.5" />;
      case "check":
        return <CheckCircle2 className="h-3.5 w-3.5" />;
      case "warn":
        return <AlertTriangle className="h-3.5 w-3.5" />;
      case "sparkle":
        return <Sparkles className="h-3.5 w-3.5" />;
    }
  };

  return (
    <Badge variant={meta.variant} className="font-mono text-[11px]">
      {renderIcon()}
      {meta.label}
    </Badge>
  );
}
