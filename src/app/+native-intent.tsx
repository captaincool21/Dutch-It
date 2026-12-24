/**
 * Links coming into the app. `dutchit://settle` only means "the payment page is done":
 * the settle screen is already open and waiting for it, so stay where we are.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  if (/^dutchit:\/\/\/?settle\/?(\?|$)/.test(path)) return initial ? '/' : null;
  return path;
}
