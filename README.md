# SIGNOVA — AI Webcam Sign Language Translator

> **Breaking Barriers. Connecting People.**

SIGNOVA is a browser-based AI demonstration of the larger SIGNOVA wearable sign-language translation project. Using a standard laptop webcam, MediaPipe Tasks Vision, and the Web Speech API, it detects hand landmarks in real time, classifies supported gestures, builds sentences, and speaks recognized words aloud—100% locally in the browser with no backend required.

---

## Core Pipeline

```
Laptop Webcam (WebRTC getUserMedia)
  → Throttled Video Capture (~18 FPS)
  → MediaPipe Hand Landmark Extraction (21 3D points per hand)
  → Gesture Classification + Temporal Stability Filter
  → Mapped Word & Sentence Builder
  → Web Speech API Text-to-Speech
```

---

## Tech Stack

- **React 19 + TypeScript + Vite**
- **Tailwind CSS + shadcn/ui-style accessible components**
- **Lucide React** icons
- **MediaPipe Tasks Vision** (`@mediapipe/tasks-vision`) running local WASM + `gesture_recognizer.task`
- **WebRTC `getUserMedia`** for live camera capture
- **Web Speech API** (`window.speechSynthesis`) for real-time speech synthesis

---

## Installation & Running Locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (typically `http://localhost:5173`) in a modern Chromium, Edge, or Firefox browser and grant webcam permission when prompted.

To create a production build:

```bash
npm run build
npm run preview
```

---

## Supported Demo Gestures

> **Note:** These are demo gesture mappings built on top of MediaPipe's pre-trained 7-gesture classifier, **not** a complete Indian Sign Language (ISL) recognition model.

| Model Gesture | Display Name | Mapped Word | Speech Output |
| :--- | :--- | :--- | :--- |
| `Open_Palm` | Open Palm | `HELLO` | "Hello" |
| `Closed_Fist` | Closed Fist | `STOP` | "Stop" |
| `Thumb_Up` | Thumbs Up | `YES` | "Yes" |
| `Thumb_Down` | Thumbs Down | `NO` | "No" |
| `Victory` | Victory / V-Sign | `PEACE` | "Peace" |
| `Pointing_Up` | Pointing Up | `WAIT` | "Wait" |
| `ILoveYou` | I Love You | `LOVE` | "Love" |

Unrecognized poses display **`Gesture not recognized`** instead of guessing a random word.

---

## Adding or Editing Gesture Mappings

All gesture-to-word mappings and recognition thresholds live in [`src/config/gestures.ts`](src/config/gestures.ts):

1. Open `src/config/gestures.ts`.
2. Edit or add an entry in `DEMO_GESTURE_MAPPINGS`:

```ts
Open_Palm: {
  modelGesture: "Open_Palm",
  displayName: "Open Palm",
  word: "HELLO",
  speechText: "Hello",
  howToSign: "Raise an open hand with all five fingers extended.",
  minConfidence: 0.65, // optional per-gesture override
},
```

3. Adjust `RECOGNITION_DEFAULTS` in the same file to tune:
   - `minConfidence`: Minimum score required (default `0.62`)
   - `stabilityDurationMs`: How long a sign must be held steady before acceptance (default `550ms`)
   - `resetDurationMs`: Neutral/no-hand pause before re-accepting the same held gesture (default `650ms`)
   - `targetInferenceFps`: Inference throttle rate (default `18` FPS)

---

## Integrating a Custom Trained Sign Language Model (e.g., ISL)

The recognition engine is decoupled from the UI through the `GestureRecognizerAdapter` interface in [`src/types/recognition.ts`](src/types/recognition.ts):

```ts
export interface GestureRecognizerAdapter {
  readonly id: string;
  readonly name: string;
  readonly isDemoModel: boolean;
  initialize(): Promise<void>;
  recognizeVideoFrame(
    video: HTMLVideoElement,
    timestampMs: number
  ): RecognitionFrameResult;
  dispose(): void;
}
```

To plug in a custom Indian Sign Language (ISL) model (TensorFlow.js, ONNX Runtime Web, or a Web Bluetooth glove stream):

1. Create a new adapter class in `src/services/` (e.g., `src/services/islTfjsRecognizer.ts`) that implements `GestureRecognizerAdapter`.
2. Use MediaPipe `HandLandmarker` (or your custom model's input pipeline) to extract the 21 hand landmarks per frame, normalize them, and run your trained ISL classifier.
3. Return `RecognitionFrameResult` with the detected `hands` and `topGesture` (`{ gestureName, confidence }`).
4. Pass your adapter instance into `useGestureRecognition({ ..., recognizerAdapter: myCustomAdapter })` inside `src/components/LiveTranslatorDashboard.tsx`.
5. Add your new ISL gesture labels to `src/config/gestures.ts`.

---

## Project Structure

```
public/
  mediapipe/wasm/          # Local MediaPipe WASM runtime files
  models/                  # Local gesture_recognizer.task model
src/
  components/
    ui/                    # Accessible UI primitives (Button, Card, Badge, Switch, Slider)
    AboutSection.tsx       # Project vision & future expansion roadmap
    HeroSection.tsx        # Hero banner with hand-landmark diagram
    HowItWorksSection.tsx  # 4-step pipeline & demo gesture reference
    LiveTranslatorDashboard.tsx  # Webcam, recognition, speech, sentence builder & history
    Navbar.tsx             # Navigation & theme toggle
    StatusBadge.tsx        # System status indicator
  config/
    gestures.ts            # Centralized gesture mappings & thresholds
  hooks/
    useGestureRecognition.ts  # Throttled inference, stability & hold-suppression state machine
    useWebcam.ts           # WebRTC getUserMedia & stream lifecycle management
  services/
    mediapipeRecognizer.ts # MediaPipe Tasks Vision GestureRecognizer adapter
    speechService.ts       # Web Speech API TTS wrapper
  types/
    recognition.ts         # Shared TypeScript interfaces
  utils/
    handOverlay.ts         # 21-point hand skeleton canvas renderer
```
