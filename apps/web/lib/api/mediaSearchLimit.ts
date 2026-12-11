const windows = new Map<string, { startedAt: number; count: number }>();
const WINDOW_MS = 60_000;
const MAX_USERS = 4096;

export function allowMediaSearch(userId: string, now = Date.now()): boolean {
  for (const [id, window] of windows) {
    if (now - window.startedAt >= WINDOW_MS) windows.delete(id);
  }
  const window = windows.get(userId);
  if (window) {
    if (window.count >= 60) return false;
    window.count += 1;
    return true;
  }
  // Fail closed rather than evict an active counter and permit quota bypass.
  if (windows.size >= MAX_USERS) return false;
  windows.set(userId, { startedAt: now, count: 1 });
  return true;
}
