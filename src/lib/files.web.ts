export async function shareFile(name: string, text: string, mimeType: string): Promise<void> {
  const url = URL.createObjectURL(new Blob([text], { type: mimeType }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Browsers can't keep a file for later, so photos stay on the phone app only. */
export async function keepPhoto(): Promise<string | undefined> {
  return undefined;
}
