import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

/** Hand a text file to the phone's share sheet. The web version is files.web.ts. */
export async function shareFile(name: string, text: string, mimeType: string): Promise<void> {
  const file = new File(Paths.cache, name);
  if (file.exists) file.delete();
  file.create();
  file.write(text);
  await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: name });
}

/** Keep a copy of a photo inside the app, since the picker's own copy is temporary. */
export async function keepPhoto(uri: string, id: string): Promise<string> {
  const copy = new File(Paths.document, `receipt-${id}.jpg`);
  await new File(uri).copy(copy);
  return copy.uri;
}
