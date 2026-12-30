import { useEffect, useState } from "react";
import { AboutSection } from "@/components/AboutSection";
import { HeroSection } from "@/components/HeroSection";
import { HowItWorksSection } from "@/components/HowItWorksSection";
import { LiveTranslatorDashboard } from "@/components/LiveTranslatorDashboard";
import { Navbar } from "@/components/Navbar";
import { speechService } from "@/services/speechService";

export function App() {
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    if (typeof window === "undefined") return "dark";
    const saved = window.localStorage.getItem("signova-theme");
    if (saved === "light" || saved === "dark") return saved;
    return "dark";
  });

  const [autoStartSignal, setAutoStartSignal] = useState(0);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    window.localStorage.setItem("signova-theme", theme);
  }, [theme]);

  const handleToggleTheme = () => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  };

  const handleStartTranslating = () => {
    speechService.unlock();
    const el = document.getElementById("translator");
    el?.scrollIntoView({ behavior: "smooth" });
    setAutoStartSignal((n) => n + 1);
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar theme={theme} onToggleTheme={handleToggleTheme} />
      <main className="flex-1">
        <HeroSection onStartTranslating={handleStartTranslating} />
        <LiveTranslatorDashboard autoStartSignal={autoStartSignal} />
        <HowItWorksSection />
        <AboutSection />
      </main>
      <footer className="border-t border-border/70 py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-xs text-muted-foreground sm:flex-row sm:px-6 lg:px-8">
          <p className="font-medium text-foreground">
            SIGNOVA — Breaking Barriers. Connecting People.
          </p>
          <p>
            Browser-based AI prototype · MediaPipe Tasks Vision + Web Speech API
          </p>
        </div>
      </footer>
    </div>
  );
}

export default App;
