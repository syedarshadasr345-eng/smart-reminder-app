import type { GestureRecognizer, GestureRecognizerResult } from '@mediapipe/tasks-vision';
import { MIN_GESTURE_CONFIDENCE } from './holdTracker';

export const GESTURE_FPS_INTERVAL_MS = 100; // ~10 fps

export interface DetectedFrameGesture {
  categoryName: string | null;
  score: number;
  handDetected: boolean;
}

export interface LocalGestureDetector {
  delegateUsed: 'GPU' | 'CPU';
  recognizeVideoFrame: (video: HTMLVideoElement, timestampMs: number) => DetectedFrameGesture;
  close: () => void;
}

function getLocalMediaPipePaths(): { wasmBasePath: string; modelAssetPath: string } {
  const base = import.meta.env.BASE_URL || '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return {
    wasmBasePath: `${normalizedBase}mediapipe/wasm`,
    modelAssetPath: `${normalizedBase}mediapipe/gesture_recognizer.task`,
  };
}

function extractResult(result: GestureRecognizerResult | null | undefined): DetectedFrameGesture {
  if (!result) {
    return { categoryName: null, score: 0, handDetected: false };
  }
  const handDetected = Array.isArray(result.landmarks) && result.landmarks.length > 0;
  const topCategory = result.gestures?.[0]?.[0];
  if (!topCategory) {
    return { categoryName: null, score: 0, handDetected };
  }
  const score = typeof topCategory.score === 'number' ? topCategory.score : 0;
  const categoryName = typeof topCategory.categoryName === 'string' ? topCategory.categoryName : null;
  if (score < MIN_GESTURE_CONFIDENCE) {
    return { categoryName: null, score, handDetected };
  }
  return { categoryName, score, handDetected };
}

export async function createLocalGestureDetector(): Promise<LocalGestureDetector> {
  const vision = await import('@mediapipe/tasks-vision');
  const { FilesetResolver, GestureRecognizer } = vision;
  const { wasmBasePath, modelAssetPath } = getLocalMediaPipePaths();

  const fileset = await FilesetResolver.forVisionTasks(wasmBasePath);

  let recognizer: GestureRecognizer;
  let delegateUsed: 'GPU' | 'CPU' = 'GPU';

  const baseOptionsCommon = {
    modelAssetPath,
  };

  try {
    recognizer = await GestureRecognizer.createFromOptions(fileset, {
      baseOptions: { ...baseOptionsCommon, delegate: 'GPU' },
      runningMode: 'VIDEO',
      numHands: 1,
      minHandDetectionConfidence: 0.55,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.55,
      cannedGesturesClassifierOptions: {
        scoreThreshold: MIN_GESTURE_CONFIDENCE,
        categoryAllowlist: ['Thumb_Up', 'Open_Palm', 'Thumb_Down'],
      },
    });
  } catch {
    delegateUsed = 'CPU';
    recognizer = await GestureRecognizer.createFromOptions(fileset, {
      baseOptions: { ...baseOptionsCommon, delegate: 'CPU' },
      runningMode: 'VIDEO',
      numHands: 1,
      minHandDetectionConfidence: 0.55,
      minHandPresenceConfidence: 0.55,
      minTrackingConfidence: 0.55,
      cannedGesturesClassifierOptions: {
        scoreThreshold: MIN_GESTURE_CONFIDENCE,
        categoryAllowlist: ['Thumb_Up', 'Open_Palm', 'Thumb_Down'],
      },
    });
  }

  return {
    delegateUsed,
    recognizeVideoFrame(video: HTMLVideoElement, timestampMs: number): DetectedFrameGesture {
      try {
        if (video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
          return { categoryName: null, score: 0, handDetected: false };
        }
        const raw = recognizer.recognizeForVideo(video, timestampMs);
        return extractResult(raw);
      } catch {
        return { categoryName: null, score: 0, handDetected: false };
      }
    },
    close() {
      try {
        recognizer.close();
      } catch {
        // Ignore cleanup errors
      }
    },
  };
}
