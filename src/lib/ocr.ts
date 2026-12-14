import { Platform } from 'react-native';

import type { OcrLine } from './receipt-parser';

type RecognizeText = (imagePath: string) => Promise<{
  blocks: { lines: { text: string; frame: OcrLine['frame']; elements?: { frame: OcrLine['frame'] }[] }[] }[];
}>;

let cached: RecognizeText | null | undefined;

/**
 * The on-device text recognizer (Google ML Kit), or null where it isn't
 * available: on the web, and inside the Expo Go app (it needs our own build).
 */
function loadRecognizer(): RecognizeText | null {
  if (cached !== undefined) return cached;
  if (Platform.OS === 'web') return (cached = null);
  try {
    // Loaded lazily: importing it where the native module is missing throws.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cached = require('@infinitered/react-native-mlkit-text-recognition').recognizeText as RecognizeText;
  } catch {
    cached = null;
  }
  return cached;
}

export function isOnDeviceReadingAvailable(): boolean {
  return loadRecognizer() !== null;
}

/** Recognise the text in a photo on the phone itself. Returns null if not available here. */
export async function recognizeOnDevice(imageUri: string): Promise<OcrLine[] | null> {
  const recognize = loadRecognizer();
  if (!recognize) return null;
  const result = await recognize(imageUri);
  return result.blocks.flatMap((b) => b.lines.map((l) => ({ text: l.text, frame: l.frame, elements: l.elements?.map((e) => ({ frame: e.frame })) })));
}
