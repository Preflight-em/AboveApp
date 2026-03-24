/**
 * Stable device identifier — persisted in AsyncStorage across cold starts.
 *
 * Generated once on first launch, then reused forever.
 * Replaces the session-scoped SESSION_DEVICE_ID in _layout.tsx.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

const STORAGE_KEY = '@above_device_id';

function generateUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });
}

let _cached: string | null = null;

/**
 * Returns a stable device ID. On first call per process reads (or creates)
 * the ID in AsyncStorage. Subsequent calls return the in-memory cache.
 */
export async function getStableDeviceId(): Promise<string> {
  if (_cached) return _cached;

  try {
    const stored = await AsyncStorage.getItem(STORAGE_KEY);
    if (stored) {
      _cached = stored;
      return stored;
    }
  } catch {
    // AsyncStorage unavailable — fall through to generate ephemeral ID
  }

  const fresh = generateUUID();
  _cached = fresh;

  try {
    await AsyncStorage.setItem(STORAGE_KEY, fresh);
  } catch {
    // Best-effort — if storage fails the ID is still usable for this session
  }

  return fresh;
}
