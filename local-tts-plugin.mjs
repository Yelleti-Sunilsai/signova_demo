import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const CLASSES_PATH = path.resolve(process.cwd(), "src/config/classes.json");

function loadSignsCatalog() {
  try {
    const raw = JSON.parse(fs.readFileSync(CLASSES_PATH, "utf8"));
    const seen = new Set();
    const list = [];
    for (const label of raw) {
      const name = String(label).replace(/^(?:\d+|Ex)\.\s*/i, "").trim();
      const slug = toSlug(name);
      if (!slug || seen.has(slug)) continue;
      seen.add(slug);
      list.push({ slug, label: String(label), name });
    }
    return list;
  } catch {
    return [];
  }
}

function toSlug(text) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.statusCode = statusCode;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(body);
}

/**
 * Vite dev/preview middleware that exposes:
 * - `GET /api/speak?text=...&rate=...` -> local `espeak-ng` WAV audio fallback
 * - `GET /api/signs` -> full 262-sign ISL catalog with URL slugs
 * - `GET /api/signs/:slug` -> metadata & word sequence for a specific sign or `/api/signs/sentence?q=...`
 */
export function localTtsPlugin() {
  const attachMiddleware = (server) => {
    const catalog = loadSignsCatalog();
    const bySlug = new Map(catalog.map((item) => [item.slug, item]));

    server.middlewares.use("/api/signs", (req, res) => {
      if (req.method !== "GET") {
        res.statusCode = 405;
        res.end("Method Not Allowed");
        return;
      }

      const url = new URL(req.url || "/", "http://localhost");
      const subPath = url.pathname.replace(/^\/+|\/+$/g, "");

      // GET /api/signs
      if (!subPath) {
        sendJson(res, 200, { total: catalog.length, signs: catalog });
        return;
      }

      // GET /api/signs/sentence?q=...
      if (subPath === "sentence") {
        const q = (url.searchParams.get("q") || "").trim();
        if (!q) {
          sendJson(res, 400, { error: "Missing query parameter 'q'" });
          return;
        }
        const words = q
          .split(/\s+/)
          .filter(Boolean)
          .map((w) => {
            const found = bySlug.get(toSlug(w));
            return found ? found.name : w;
          });
        sendJson(res, 200, {
          mode: "sentence",
          slug: "sentence",
          title: q,
          words,
        });
        return;
      }

      // GET /api/signs/:slug
      const slug = decodeURIComponent(subPath).toLowerCase();
      const entry = bySlug.get(slug);
      if (!entry) {
        sendJson(res, 404, { error: `Unknown sign slug: ${slug}` });
        return;
      }

      sendJson(res, 200, {
        mode: "sign",
        slug: entry.slug,
        label: entry.label,
        title: entry.name,
        words: [entry.name],
      });
    });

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
