import * as ImagePicker from 'expo-image-picker';

import type { Bill } from './types';

export interface PickedImage {
  uri: string;
  base64: string;
  mimeType: string;
}

/** Take a photo with the camera, or choose one from the gallery. Returns null if cancelled. */
export async function pickReceipt(source: 'camera' | 'library'): Promise<PickedImage | null> {
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    base64: true,
    // Receipts need to stay readable, but full-resolution photos are slow to upload.
    quality: 0.6,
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

/** Sends the photo to our server route, which asks Claude to read the bill. */
export async function readReceipt(image: PickedImage): Promise<Bill> {
  const res = await fetch('/api/parse-receipt', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ imageBase64: image.base64, mediaType: image.mimeType }),
  });
  const body = await res.json().catch(() => null);
  if (!res.ok || !body?.bill) {
    throw new Error(body?.error ?? `Could not read the bill (error ${res.status}).`);
  }
  return body.bill as Bill;
}
