/** Browser version of storage.ts. There is no storage while a page is rendered on the server. */
export const load = (key: string): string | null => (typeof window === 'undefined' ? null : window.localStorage.getItem(key));
export const save = (key: string, value: string): void => {
  if (typeof window !== 'undefined') window.localStorage.setItem(key, value);
};
