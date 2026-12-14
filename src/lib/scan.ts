import * as ImagePicker from 'expo-image-picker';

import { recognizeOnDevice } from './ocr';
import { parseReceiptLines } from './receipt-parser';
import type { Bill } from './types';

export interface PickedImage {
  uri: string;
  base64: string;
  mimeType: string;
}

/** How a bill got into the app. */
export type BillSource = 'device' | 'ai' | 'sample' | 'manual';

/** Take a photo with the camera, or choose one from the gallery. Returns null if cancelled. */
export async function pickReceipt(source: 'camera' | 'library'): Promise<PickedImage | null> {
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    // Kept for "Read with AI"; on-device reading uses the file itself.
    base64: true,
    // Receipts need to stay readable, but full-resolution photos are slow to upload.
    quality: 0.7,
  };

  let result: ImagePicker.ImagePickerResult;
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new Error('Camera permission is needed to photograph the bill.');
    result = await ImagePicker.launchCameraAsync(options);
  } else {
    result = await ImagePicker.launchImageLibraryAsync(options);
  }

  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];
  if (!asset.base64) throw new Error('Could not read the image.');
  return { uri: asset.uri, base64: asset.base64, mimeType: asset.mimeType ?? 'image/jpeg' };
}

/**
 * Read the bill on the phone, free and offline, with text recognition plus
 * simple rules. Returns null when that isn't available here (web, Expo Go)
 * or when no items could be found.
 */
export async function readOnDevice(image: PickedImage): Promise<Bill | null> {
  const lines = await recognizeOnDevice(image.uri);
  if (!lines) return null;
  const { bill } = parseReceiptLines(lines);
  return bill.items.length > 0 ? bill : null;
}

/** Send the photo to our server route, which asks Claude to read the bill. */
/** Reading with AI isn't switched on: the server has no Anthropic key. */
export class AiUnavailableError extends Error {
  constructor() {
    super("Reading with AI isn't set up in this version of the app.");
    this.name = 'AiUnavailableError';
  }
}

export async function readWithAI(image: PickedImage): Promise<Bill> {
  // Relative URL: the dev server in development; in app builds, the hosted
  // server EAS deploys alongside the build (EXPO_UNSTABLE_DEPLOY_SERVER).
  let res: Response;
  try {
    res = await fetch('/api/parse-receipt', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64: image.base64, mediaType: image.mimeType }),
    });
  } catch {
    throw new Error("Couldn't reach the AI bill reader. Check your internet connection.");
  }
  if (res.status === 503) throw new AiUnavailableError();
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.bill) {
    throw new Error(body?.error ?? `Could not read the bill (error ${res.status}).`);
  }
  return body.bill as Bill;
}
