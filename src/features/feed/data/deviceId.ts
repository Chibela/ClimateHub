/**
 * Anonymous per-browser id for the mock backend. (With Supabase, the
 * anonymous session that AuthProvider creates plays this role.)
 */
const KEY = "climatehub_device_id";
let memoryId: string | null = null;

export function getDeviceId(): string {
  try {
    let id = localStorage.getItem(KEY);
    if (!id) {
      id = crypto.randomUUID();
      localStorage.setItem(KEY, id);
    }
    return id;
  } catch {
    // Storage blocked (private mode etc.): remember for this tab only.
    memoryId ??= crypto.randomUUID();
    return memoryId;
  }
}

export function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // storage unavailable: likes last until the tab closes
  }
}
