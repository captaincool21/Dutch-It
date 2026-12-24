import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { decode } from 'jpeg-js';

import { parseReceiptLines } from './receipt-parser';
import type { Bill } from './types';
import { decodeModel, type Model } from './vision/classify';
import { grayFromRgba } from './vision/image';
import { MODEL } from './vision/model';
import { readText } from './vision/read';

export interface PickedImage {
  uri: string;
  width: number;
  height: number;
}

/** How a bill got into the app. */
export type BillSource = 'photo' | 'sample' | 'manual';

/** Take a photo with the camera, or choose one from the gallery. Returns null if cancelled. */
export async function pickReceipt(source: 'camera' | 'library'): Promise<PickedImage | null> {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.9 };
  let result: ImagePicker.ImagePickerResult;
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) throw new Error('Camera permission is needed to photograph the bill.');
    result = await ImagePicker.launchCameraAsync(options);
  } else {
    result = await ImagePicker.launchImageLibraryAsync(options);
  }
  if (result.canceled || !result.assets?.length) return null;
  const { uri, width, height } = result.assets[0];
  return { uri, width, height };
}

/** Enough detail for small print, small enough to read quickly. */
const PIXELS = 2_000_000;

let model: Model | null = null;

/**
 * Read the bill with our own code (src/lib/vision), on this device: no internet,
 * no AI service, no OCR library. Returns null if no items could be found.
 */
export async function readBill(image: PickedImage): Promise<Bill | null> {
  const context = ImageManipulator.manipulate(image.uri);
  const factor = Math.sqrt(PIXELS / Math.max(1, image.width * image.height));
  if (factor < 1) context.resize({ width: Math.round(image.width * factor), height: null });
  const rendered = await context.renderAsync();
  const { base64 } = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 1, base64: true });
  if (!base64) throw new Error('Could not open the photo.');

  const text = atob(base64.replace(/^data:[^,]*,/, ''));
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < bytes.length; i++) bytes[i] = text.charCodeAt(i);
  const pixels = decode(bytes, { useTArray: true, formatAsRGBA: true });
  model ??= decodeModel(MODEL);
  // Let the screen redraw between lines, so the app doesn't look frozen.
  const breathe = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
  await breathe();
  const { lines } = await readText(model, grayFromRgba(pixels.data, pixels.width, pixels.height), breathe);
  const { bill } = parseReceiptLines(lines);
  return bill.items.length > 0 ? bill : null;
}
