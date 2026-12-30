import { useEffect, useState } from "react";
import { AboutSection } from "@/components/AboutSection";
import { HeroSection } from "@/components/HeroSection";
import { HowItWorksSection } from "@/components/HowItWorksSection";
import { LiveTranslatorDashboard } from "@/components/LiveTranslatorDashboard";
import { Navbar } from "@/components/Navbar";
import { PracticePage } from "@/components/PracticePage";
import { speechService } from "@/services/speechService";

export type AppRoute =
  | { page: "home" }
  | { page: "practice"; slug: string | null; sentenceQuery: string | null };

function readRouteFromPath(): AppRoute {
  if (typeof window === "undefined") return { page: "home" };
  const pathname = window.location.pathname.replace(/\/+$/, "") || "/";
  if (pathname === "/practice") {
    return { page: "practice", slug: null, sentenceQuery: null };
  }
  if (pathname.startsWith("/practice/")) {
    const slug = decodeURIComponent(pathname.slice("/practice/".length));
    const params = new URLSearchParams(window.location.search);
    const sentenceQuery = params.get("q");
    return {
      page: "practice",
      slug: slug || null,
      sentenceQuery,
    };
  }
  return { page: "home" };
}

export function App() {
  const [theme, setTheme] = useState<"light" | "dark">(() => {
    if (typeof window === "undefined") return "dark";
    const saved = window.localStorage.getItem("signova-theme");
    if (saved === "light" || saved === "dark") return saved;
    return "dark";
  });

  const [route, setRoute] = useState<AppRoute>(readRouteFromPath);
  const [autoStartSignal, setAutoStartSignal] = useState(0);

  useEffect(() => {
    const onPopState = () => setRoute(readRouteFromPath());
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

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

  const navigateHome = (hash?: string) => {
    const targetUrl = hash ? `/${hash}` : "/";
    if (window.location.pathname + window.location.hash !== targetUrl) {
      window.history.pushState({}, "", targetUrl);
    }
    setRoute({ page: "home" });

    if (hash) {
      window.setTimeout(() => {
        document
          .getElementById(hash.replace("#", ""))
          ?.scrollIntoView({ behavior: "smooth" });
      }, 40);
    } else {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const navigatePractice = (
    slug: string | null = null,
    sentenceQuery: string | null = null
  ) => {
    let targetUrl = "/practice";
    if (slug) {
      targetUrl = `/practice/${encodeURIComponent(slug)}`;
      if (slug === "sentence" && sentenceQuery) {
        targetUrl += `?q=${encodeURIComponent(sentenceQuery)}`;
      }
    }
    if (
      window.location.pathname + window.location.search !==
      targetUrl
    ) {
      window.history.pushState({}, "", targetUrl);
    }
    setRoute({ page: "practice", slug, sentenceQuery });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleStartTranslating = () => {
    speechService.unlock();
    navigateHome("#translator");
    setAutoStartSignal((n) => n + 1);
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <Navbar
        theme={theme}
        onToggleTheme={handleToggleTheme}
        activeRoute={route.page}
        onNavigateHome={navigateHome}
        onNavigatePractice={() => navigatePractice(null)}
      />
      <main className="flex-1">
        {route.page === "practice" ? (
          <PracticePage
            slug={route.slug}
            sentenceQuery={route.sentenceQuery}
            onNavigatePractice={navigatePractice}
            onBackToTranslator={() => navigateHome("#translator")}
          />
        ) : (
          <>
            <HeroSection onStartTranslating={handleStartTranslating} />
            <LiveTranslatorDashboard autoStartSignal={autoStartSignal} />
            <HowItWorksSection />
            <AboutSection />
          </>
        )}
      </main>
      <footer className="border-t border-border/70 py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-xs text-muted-foreground sm:flex-row sm:px-6 lg:px-8">
          <p className="font-medium text-foreground">
            SIGNOVA — Breaking Barriers. Connecting People.
          </p>
          <p>
            Browser-based AI prototype · MediaPipe + Sanket ONNX + Web Speech API
          </p>
        </div>
      </footer>
    </div>
  );
}

export default App;
