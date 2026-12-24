/** Makes the browser's own parts (scroll bars, form fields) match. */
export function applyScheme(look: 'system' | 'light' | 'dark') {
  if (typeof document !== 'undefined') document.documentElement.style.colorScheme = look === 'system' ? 'light dark' : look;
}
