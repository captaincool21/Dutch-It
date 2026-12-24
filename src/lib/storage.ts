import Storage from 'expo-sqlite/kv-store';

/** Small key-value store on the phone (SQLite). The web version is storage.web.ts. */
export const load = (key: string): string | null => Storage.getItemSync(key);
export const save = (key: string, value: string): void => Storage.setItemSync(key, value);
