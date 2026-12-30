import * as ort from "onnxruntime-web/wasm";
import classes from "@/config/classes.json";
import { NUM_LANDMARKS } from "@/services/sanketLandmarks";

export const CLASSES: readonly string[] = classes;
const OUTPUT_NAME = "scores";

export interface SignPrediction {
  label: string;
  name: string;
  score: number;
  probability: number;
}

export interface ClassificationResult {
  top5: SignPrediction[];
  ms: number;
}

export function signName(label: string): string {
  return label.replace(/^(?:\d+|Ex)\.\s*/i, "").trim();
}

export function toInputs(
  landmarks: number[][][],
  mask: boolean[][]
): Record<string, ort.Tensor> {
  const frames = landmarks.length;
  if (frames === 0) {
    throw new Error("At least one frame is needed for classification");
  }

  const points = new Float32Array(frames * NUM_LANDMARKS * 3);
  const found = new Uint8Array(frames * NUM_LANDMARKS);

  for (let f = 0; f < frames; f++) {
    for (let p = 0; p < NUM_LANDMARKS; p++) {
      const at = f * NUM_LANDMARKS + p;
      points.set(landmarks[f][p], at * 3);
      found[at] = mask[f][p] ? 1 : 0;
    }
  }

  return {
    landmarks: new ort.Tensor("float32", points, [
      1,
      frames,
      NUM_LANDMARKS,
      3,
    ]),
    mask: new ort.Tensor("bool", found, [1, frames, NUM_LANDMARKS]),
    lengths: new ort.Tensor("int64", BigInt64Array.from([BigInt(frames)]), [
      1,
    ]),
  };
}

export function topPredictions(
  scores: ArrayLike<number>,
  labels: readonly string[] = CLASSES,
  count = 5
): SignPrediction[] {
  const values = Array.from(scores);
  const max = Math.max(...values);
  const exps = values.map((score) => Math.exp(score - max));
  const total = exps.reduce((sum, value) => sum + value, 0);

  return values
    .map((score, i) => ({ i, score }))
    .sort((a, b) => b.score - a.score)
    .slice(0, count)
    .map(({ i, score }) => ({
      label: labels[i],
      name: signName(labels[i]),
      score,
      probability: total > 0 ? exps[i] / total : 0,
    }));
}

export async function createSanketSession(
  modelBytes: Uint8Array
): Promise<ort.InferenceSession> {
  return ort.InferenceSession.create(modelBytes, {
    executionProviders: ["wasm"],
  });
}

export async function classifySequence(
  session: Pick<ort.InferenceSession, "run">,
  landmarks: number[][][],
  mask: boolean[][]
): Promise<SignPrediction[]> {
  const outputs = await session.run(toInputs(landmarks, mask));
  const scores = outputs[OUTPUT_NAME]?.data;
  if (!(scores instanceof Float32Array) || scores.length !== CLASSES.length) {
    throw new Error(
      `Expected ${CLASSES.length} float32 scores, got ${scores?.length ?? 0}`
    );
  }
  return topPredictions(scores);
}
