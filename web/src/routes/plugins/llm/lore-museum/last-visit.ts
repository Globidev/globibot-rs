// When we were last in the house, for who comes back after a while to start in their own bedroom.
// Kept by the browser
const STORAGE_KEY = 'house_last_visit';
const LONG_MS = 30 * 60_000;

/** Also for who was never here. `saved` is what `saveVisit` left */
export const isLongAgo = (saved: string | null, now: number) =>
  // Anything unreadable counts as long ago
  !(now - Number(saved ?? 0) <= LONG_MS);

export function wasLongAway(): boolean {
  try {
    return isLongAgo(localStorage.getItem(STORAGE_KEY), Date.now());
  } catch {
    // We can't know: that would be every time
    return false;
  }
}

/** Every now and then while we're in the house */
export function saveVisit() {
  try {
    localStorage.setItem(STORAGE_KEY, String(Date.now()));
  } catch {
    // Nothing to remember it with
  }
}
