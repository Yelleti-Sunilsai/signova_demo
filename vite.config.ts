import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { localTtsPlugin } from "./local-tts-plugin.mjs";

export default defineConfig({
  plugins: [react(), localTtsPlugin()],
  resolve: {
    alias: {
      "@": new URL("./src", import.meta.url).pathname,
    },
  },
  optimizeDeps: {
    exclude: ["@mediapipe/tasks-vision", "onnxruntime-web"],
  },
  worker: {
    format: "es",
  },
});
