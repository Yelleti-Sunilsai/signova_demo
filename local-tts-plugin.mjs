import { execFile } from "node:child_process";

/**
 * Vite dev/preview middleware that exposes `/api/speak?text=...&rate=...`
 * using the local `espeak-ng` binary to stream WAV audio.
 * Used as an automatic fallback when the browser's Web Speech API has no
 * voices or fails with `synthesis-failed` (common in sandboxed Linux browsers).
 */
export function localTtsPlugin() {
  const attachMiddleware = (server) => {
    server.middlewares.use("/api/speak", (req, res) => {
      if (req.method !== "GET") {
        res.statusCode = 405;
        res.end("Method Not Allowed");
        return;
      }

      const url = new URL(req.url || "/", "http://localhost");
      const rawText = (url.searchParams.get("text") || "").trim();
      const rawRate = Number.parseFloat(url.searchParams.get("rate") || "1");
      const rate = Number.isFinite(rawRate)
        ? Math.min(2, Math.max(0.5, rawRate))
        : 1;
      const wpm = Math.round(165 * rate);

      if (!rawText) {
        res.statusCode = 400;
        res.end("Missing text parameter");
        return;
      }

      const safeText = rawText.slice(0, 300);

      execFile(
        "espeak-ng",
        ["--stdout", "-s", String(wpm), safeText],
        { encoding: "buffer", maxBuffer: 5 * 1024 * 1024 },
        (err, stdout) => {
          if (err || !stdout || stdout.length === 0) {
            res.statusCode = 501;
            res.end("Local espeak-ng unavailable");
            return;
          }

          res.statusCode = 200;
          res.setHeader("Content-Type", "audio/wav");
          res.setHeader("Content-Length", String(stdout.length));
          res.setHeader("Cache-Control", "no-store");
          res.end(stdout);
        }
      );
    });
  };

  return {
    name: "signova-local-tts",
    configureServer: attachMiddleware,
    configurePreviewServer: attachMiddleware,
  };
}
