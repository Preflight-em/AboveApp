/**
 * Drone specs lookup — stub service.
 *
 * TODO: Replace with a real drone specs API or authoritative database.
 * The entries below are SAMPLE DATA ONLY — included for development/demo purposes.
 * They are not guaranteed to be accurate or complete.
 *
 * Recommended next step: integrate an authoritative source such as:
 *   - A curated internal JSON database maintained by the team
 *   - An external drone specs API (e.g. DroneDB, manufacturer feeds)
 *   - A Supabase `drone_specs` table populated from a vetted source
 *
 * The function signature is stable — swap the lookup implementation without
 * changing any call sites.
 */

// Key: canonical model name. Value: MTOW in grams.
// SAMPLE DATA ONLY — not guaranteed accurate or complete.
const SAMPLE_DRONE_WEIGHTS: Record<string, number> = {
  // DJI — mini class
  'DJI Mini 2':        249,
  'DJI Mini 3':        249,
  'DJI Mini 3 Pro':    249,
  'DJI Mini 4 Pro':    249,
  // DJI — air class
  'DJI Air 2S':        595,
  'DJI Air 3':         720,
  // DJI — mavic class
  'DJI Mavic 3':       895,
  'DJI Mavic 3 Pro':   958,
  'DJI Mavic 3 Classic': 895,
  // DJI — phantom class
  'DJI Phantom 4 Pro': 1375,
  // DJI — nano / FPV
  'DJI Neo':           135,
  'DJI Neo 2':         167,
  'DJI Avata 2':       377,
  // Autel
  'Autel EVO Nano':    249,
  'Autel EVO Lite':    820,
  'Autel EVO II Pro':  1150,
  // Parrot
  'Parrot Anafi':      320,
  'Parrot Anafi USA':  500,
};

export type DroneSpec = {
  modelName:    string;
  weightGrams:  number;
  source:       'local' | 'remote';
  imageAsset?:  number; // local RN require() asset ref; undefined until images are bundled
};

export type DroneSpecsResult =
  | { found: true;  modelName: string; weightGrams: number; source: 'local' | 'remote'; confidence: 'exact' | 'alias' | 'manual'; imageAsset?: number }
  | { found: false };

// SAMPLE — no drone images are bundled yet; all entries are commented out.
// TODO: Add local require() paths here once image assets are available.
// Key must match the canonical modelName exactly (same casing as SAMPLE_DRONE_WEIGHTS).
const DRONE_IMAGE_MAP: Partial<Record<string, number>> = {
  // 'DJI Mini 4 Pro': require('../../assets/drones/dji-mini-4-pro.png'),
  // 'DJI Mavic 3':    require('../../assets/drones/dji-mavic-3.png'),
};

/**
 * Returns a local bundled image asset (require() result) for a known drone model.
 * Currently returns undefined for all models — no images are bundled yet.
 * TODO: Populate DRONE_IMAGE_MAP with real assets to enable drone avatars.
 */
export function getDroneImageAsset(modelName: string): number | undefined {
  return DRONE_IMAGE_MAP[modelName.trim()];
}

/**
 * Looks up specs for a drone model name.
 * Returns { found: false } when no match is found — never throws.
 * Async-ready: the signature supports a future remote lookup without changing call sites.
 */
export async function findDroneSpecs(model: string): Promise<DroneSpecsResult> {
  const trimmed = model.trim();
  if (!trimmed) return { found: false };

  // Exact match first
  if (SAMPLE_DRONE_WEIGHTS[trimmed] !== undefined) {
    return { found: true, modelName: trimmed, weightGrams: SAMPLE_DRONE_WEIGHTS[trimmed], source: 'local', confidence: 'exact', imageAsset: DRONE_IMAGE_MAP[trimmed] };
  }

  // Case-insensitive fallback
  const lower = trimmed.toLowerCase();
  for (const [key, weight] of Object.entries(SAMPLE_DRONE_WEIGHTS)) {
    if (key.toLowerCase() === lower) {
      return { found: true, modelName: key, weightGrams: weight, source: 'local', confidence: 'alias', imageAsset: DRONE_IMAGE_MAP[key] };
    }
  }

  // TODO: Add remote lookup here (drone specs API / Supabase drone_specs table)
  return { found: false };
}

/**
 * Searches the drone database by partial query (case-insensitive substring match).
 * Returns all matching entries sorted alphabetically.
 *
 * Currently searches the local sample database only.
 * TODO: Replace or extend with a real drone specs API / Supabase drone_specs table.
 */
export async function searchDroneSpecs(query: string): Promise<DroneSpec[]> {
  const q = query.trim().toLowerCase();

  // TODO: Add remote search here when connected to a real drone specs source.
  // An empty query returns the full list (lets a picker open the full list on tap,
  // before the user starts typing).
  return Object.entries(SAMPLE_DRONE_WEIGHTS)
    .filter(([key]) => q === '' || key.toLowerCase().includes(q))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([modelName, weightGrams]) => ({ modelName, weightGrams, source: 'local' as const, imageAsset: DRONE_IMAGE_MAP[modelName] }));
}
