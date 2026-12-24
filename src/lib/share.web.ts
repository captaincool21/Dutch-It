/** Opens the browser's share sheet, or copies the text where there isn't one. */
export async function shareText(message: string): Promise<'shared' | 'copied'> {
  if (navigator.share) {
    try {
      await navigator.share({ text: message });
      return 'shared';
    } catch (e) {
      if (e instanceof Error && e.name === 'AbortError') return 'shared'; // they closed it
    }
  }
  if (!navigator.clipboard) throw new Error("This browser can't share. Copy the link or code by hand.");
  await navigator.clipboard.writeText(message);
  return 'copied';
}
