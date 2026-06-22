/**
 * ensureLocation — single, robust entry point for acquiring a valid device
 * position before running a flight check.
 *
 * Handles every failure mode explicitly and returns a discriminated result so
 * callers can render a clear UI state (never a silent console.log, never a
 * fabricated fallback coordinate):
 *   - device location services disabled
 *   - permission not granted / denied / blocked (cannot ask again) / restricted
 *   - getCurrentPositionAsync throwing
 *   - the position request timing out
 *   - missing / invalid coordinates
 *
 * On success it returns a validated Coordinate (via readValidLocationUpdate).
 * On any failure it returns { ok: false } with a `kind` and whether opening the
 * device Settings is the relevant remedy.
 */
import * as Location from 'expo-location';
import type { Coordinate } from '@/types/flight';
import { readValidLocationUpdate } from '@/utils/location';

export type LocationFailureKind =
  | 'services_disabled'    // device-level location services are off
  | 'permission_denied'    // permission not granted, but the OS can ask again
  | 'permission_blocked'   // denied + cannot ask again — only Settings can fix it
  | 'restricted'           // restricted by policy (MDM / parental controls)
  | 'position_unavailable' // getCurrentPositionAsync threw / GPS could not fix
  | 'timeout'              // the position request exceeded POSITION_TIMEOUT_MS
  | 'invalid_coords';      // coordinates were missing or out of range

export type EnsureLocationResult =
  | { ok: true; coordinate: Coordinate }
  | { ok: false; kind: LocationFailureKind; canOpenSettings: boolean };

/** Position acquisition is aborted after this many ms. */
const POSITION_TIMEOUT_MS = 12_000;

class LocationTimeoutError extends Error {}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new LocationTimeoutError('location timeout')), ms);
    promise.then(
      (value) => { clearTimeout(timer); resolve(value); },
      (err)   => { clearTimeout(timer); reject(err); },
    );
  });
}

export async function ensureLocation(source = 'ensureLocation'): Promise<EnsureLocationResult> {
  // 1. Are device location services enabled at all?
  //    Distinguishes "services off" from "permission denied" — different remedy.
  try {
    const servicesEnabled = await Location.hasServicesEnabledAsync();
    if (!servicesEnabled) {
      return { ok: false, kind: 'services_disabled', canOpenSettings: true };
    }
  } catch {
    // Could not determine — fall through to the permission flow rather than block.
  }

  // 2. Foreground permission.
  let permission: Location.LocationPermissionResponse;
  try {
    permission = await Location.requestForegroundPermissionsAsync();
  } catch {
    return { ok: false, kind: 'permission_denied', canOpenSettings: true };
  }

  if (permission.status !== 'granted') {
    // restricted (policy-limited) surfaces as a distinct status on some platforms.
    if ((permission.status as string) === 'restricted') {
      return { ok: false, kind: 'restricted', canOpenSettings: true };
    }
    // Denied and the OS will no longer prompt → Settings is the only path forward.
    if (permission.canAskAgain === false) {
      return { ok: false, kind: 'permission_blocked', canOpenSettings: true };
    }
    return { ok: false, kind: 'permission_denied', canOpenSettings: false };
  }

  // 3. Acquire a current position, bounded by a timeout.
  let location: Location.LocationObject;
  try {
    location = await withTimeout(
      Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
      POSITION_TIMEOUT_MS,
    );
  } catch (err) {
    if (err instanceof LocationTimeoutError) {
      return { ok: false, kind: 'timeout', canOpenSettings: false };
    }
    return { ok: false, kind: 'position_unavailable', canOpenSettings: false };
  }

  // 4. Validate the returned coordinates — never trust them blindly.
  const { coordinate, isValid } = readValidLocationUpdate(location, source);
  if (!isValid || !coordinate) {
    return { ok: false, kind: 'invalid_coords', canOpenSettings: false };
  }

  return { ok: true, coordinate };
}
