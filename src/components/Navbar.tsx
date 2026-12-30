import { Moon, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";

interface NavbarProps {
  theme: "light" | "dark";
  onToggleTheme: () => void;
  activeRoute: "home" | "practice";
  onNavigateHome: (hash?: string) => void;
  onNavigatePractice: () => void;
}

const HOME_LINKS = [
  { label: "Home", hash: "#home" },
  { label: "Live Translator", hash: "#translator" },
  { label: "How It Works", hash: "#how-it-works" },
  { label: "About Project", hash: "#about" },
];

export function Navbar({
  theme,
  onToggleTheme,
  activeRoute,
  onNavigateHome,
  onNavigatePractice,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onNavigateHome("#home");
          }}
          className="flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-lg"
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-signova-bg text-signova-accent border border-signova-secondary/40 dark:bg-signova-accent dark:text-signova-bg">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2" />
              <path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2" />
              <path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8" />
              <path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15" />
            </svg>
          </div>
          <div className="flex flex-col">
            <span className="font-display text-base font-bold tracking-tight leading-none">
              SIGNOVA
            </span>
            <span className="text-[10px] font-medium uppercase tracking-widest text-muted-foreground mt-0.5">
              Sign-to-Speech AI
            </span>
          </div>
        </a>

        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-1"
        >
          {HOME_LINKS.map((link) => (
            <a
              key={link.hash}
              href={`/${link.hash}`}
              onClick={(e) => {
                e.preventDefault();
                onNavigateHome(link.hash);
              }}
              className="rounded-lg px-3.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary/70 hover:text-foreground"
            >
              {link.label}
            </a>
          ))}
          <a
            href="/practice"
            onClick={(e) => {
              e.preventDefault();
              onNavigatePractice();
            }}
            className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors ${
              activeRoute === "practice"
                ? "bg-secondary text-foreground font-semibold"
                : "text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
            }`}
          >
            Practice
          </a>
        </nav>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() =>
              activeRoute === "practice"
                ? onNavigateHome("#translator")
                : onNavigatePractice()
            }
            className="md:hidden"
          >
            {activeRoute === "practice" ? "Translator" : "Practice"}
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={onToggleTheme}
            aria-label={
              theme === "dark" ? "Switch to light theme" : "Switch to dark theme"
            }
            title={
              theme === "dark" ? "Switch to light theme" : "Switch to dark theme"
            }
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4" />
            ) : (
              <Moon className="h-4 w-4" />
            )}
          </Button>
          <Button
            size="sm"
            variant="accent"
            className="hidden sm:inline-flex"
            onClick={onNavigatePractice}
          >
            Practice Signs
          </Button>
        </div>
      </div>
    </header>
  );
}
