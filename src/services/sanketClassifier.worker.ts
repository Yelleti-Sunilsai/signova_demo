import * as ort from "onnxruntime-web/wasm";
import {
  classifySequence,
  createSanketSession,
  type SignPrediction,
} from "@/services/sanketClassifier";

ort.env.wasm.wasmPaths = {
  wasm: "/ort/ort-wasm-simd-threaded.wasm",
};
ort.env.wasm.numThreads = 1;

export type ClassifierWorkerRequest =
  | { id: number; type: "load"; url: string }
  | {
      id: number;
      type: "classify";
      landmarks: number[][][];
      mask: boolean[][];
    };

export type ClassifierWorkerResponse =
  | { id: number; ok: true; type: "load"; bytes: number; loadMs: number }
  | {
      id: number;
      ok: true;
      type: "classify";
      top5: SignPrediction[];
      ms: number;
    }
  | { id: number; ok: false; error: string };

const scope = self as unknown as {
  onmessage: ((event: MessageEvent<ClassifierWorkerRequest>) => void) | null;
  postMessage(message: ClassifierWorkerResponse): void;
};

let session: ort.InferenceSession | null = null;

async function handle(
  request: ClassifierWorkerRequest
): Promise<ClassifierWorkerResponse> {
  if (request.type === "load") {
    const start = performance.now();
    const response = await fetch(request.url);
    if (!response.ok) {
      throw new Error(`Failed to fetch ${request.url} (${response.status})`);
    }
    const bytes = new Uint8Array(await response.arrayBuffer());
    await session?.release();
    session = await createSanketSession(bytes);
    return {
      id: request.id,
      ok: true,
      type: "load",
      bytes: bytes.length,
      loadMs: performance.now() - start,
    };
  }

  if (!session) {
    throw new Error("ONNX classifier session is not loaded");
  }

  const start = performance.now();
  const top5 = await classifySequence(session, request.landmarks, request.mask);
  return {
    id: request.id,
    ok: true,
    type: "classify",
    top5,
    ms: performance.now() - start,
  };
}

scope.onmessage = (event) => {
  handle(event.data).then(
    (response) => scope.postMessage(response),
    (error: unknown) =>
      scope.postMessage({
        id: event.data.id,
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      })
  );
};
