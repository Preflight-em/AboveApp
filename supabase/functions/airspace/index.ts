/**
 * airspace — Edge Function
 *
 * Routes:
 *   GET /airspace/check?lat=&lon=&altitude=   → airspace safety check
 *   GET /airspace/permitted-zones             → list of permitted zones (stub)
 *   GET /airspace/notam-search?lat=&lon=&radius= → active NOTAMs (stub)
 *
 * Routing strategy: param-based for /check, path-based fallback for stubs.
 * Any GET with valid lat + lon query params is treated as an airspace check.
 * This is robust to URL normalization — no path parsing required for the
 * critical endpoint.
 *
 * ⚠️  TEMPORARY: All responses are based on a geographic rule engine for
 * Israeli airspace (airport CTR radii + known restricted areas).
 * Replace with a real CAAI / aviation-data API when available.
 * All responses include usedFallback: true so the UI shows the disclaimer banner.
 */

import { CORS, json } from "../_shared/cors.ts";

// ── Haversine distance ────────────────────────────────────────────────────────

function distKm(
  lat1: number, lon1: number,
  lat2: number, lon2: number,
): number {
  const R    = 6_371;
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a    =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
    Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// ── Israeli airports / ATZs ───────────────────────────────────────────────────
// Radii are conservative approximations of drone exclusion zones.
// prohibitedKm: hard no-fly zone around runway
// restrictedKm: permit required / reduced altitude

const AIRPORTS = [
  { name: "נתב\"ג",              lat: 32.0055, lon: 34.8854, prohibitedKm: 5,  restrictedKm: 15 },
  { name: "נמל תעופה חיפה",       lat: 32.8093, lon: 35.0435, prohibitedKm: 3,  restrictedKm: 8  },
  { name: "שדה דב (אזור מוגבל)",  lat: 32.1144, lon: 34.7817, prohibitedKm: 5,  restrictedKm: 10 },
  { name: "נמל תעופה רמון",       lat: 30.7756, lon: 34.9569, prohibitedKm: 5,  restrictedKm: 15 },
  { name: "נמל תעופה אילת",       lat: 29.5611, lon: 34.9436, prohibitedKm: 3,  restrictedKm: 8  },
  { name: "שדה תעופה בן גוריון",   lat: 31.1332, lon: 34.8739, prohibitedKm: 3,  restrictedKm: 8  },
  { name: "פלמחים (צבאי)",        lat: 31.8956, lon: 34.6908, prohibitedKm: 5,  restrictedKm: 12 },
  { name: "רמת דוד (צבאי)",       lat: 32.6651, lon: 35.1794, prohibitedKm: 5,  restrictedKm: 12 },
  { name: "חצרים (צבאי)",         lat: 31.2327, lon: 34.6638, prohibitedKm: 5,  restrictedKm: 12 },
  { name: "נבטים (צבאי)",         lat: 30.9505, lon: 34.9006, prohibitedKm: 5,  restrictedKm: 12 },
];

// ── Airspace classifier ───────────────────────────────────────────────────────

type Classification = {
  zoneType:            "OPEN" | "RESTRICTED" | "PROHIBITED";
  recommendation:      "SAFE_TO_FLY" | "FLY_WITH_CAUTION" | "DO_NOT_FLY";
  maxPermittedAltitude: number;
  nearestAirportName:  string | null;
  nearestAirportKm:    number | null;
  requiresPermit:      boolean;
  restrictions:        string[];
  warnings:            string[];
  explanation:         string;
  isProhibited:        boolean;
  isRestricted:        boolean;
};

function classifyLocation(lat: number, lon: number, requestedAlt: number): Classification {
  let nearestName: string | null = null;
  let nearestKm                  = Infinity;

  // Find nearest airport
  for (const ap of AIRPORTS) {
    const d = distKm(lat, lon, ap.lat, ap.lon);
    if (d < nearestKm) {
      nearestKm   = d;
      nearestName = ap.name;
    }

    // Hard prohibited zone
    if (d < ap.prohibitedKm) {
      return {
        zoneType:             "PROHIBITED",
        recommendation:       "DO_NOT_FLY",
        maxPermittedAltitude: 0,
        nearestAirportName:   ap.name,
        nearestAirportKm:     Math.round(d * 10) / 10,
        requiresPermit:       false,
        restrictions:         [`אסור לטוס בתוך ${ap.prohibitedKm} ק"מ מ${ap.name}`],
        warnings:             [],
        explanation:          `המיקום נמצא בתוך אזור אסור לטיסה (${d.toFixed(1)} ק"מ מ${ap.name}). טיסת רחפן אסורה ללא אישור מיוחד של רשות התעופה.`,
        isProhibited:         true,
        isRestricted:         false,
      };
    }

    // Restricted / CTR fringe
    if (d < ap.restrictedKm) {
      return {
        zoneType:             "RESTRICTED",
        recommendation:       "DO_NOT_FLY",
        maxPermittedAltitude: 0,
        nearestAirportName:   ap.name,
        nearestAirportKm:     Math.round(d * 10) / 10,
        requiresPermit:       true,
        restrictions:         [`נדרש אישור מוקדם מ${ap.name} (${d.toFixed(1)} ק"מ)`],
        warnings:             ["יש לפנות לרשות התעופה לפני הטיסה"],
        explanation:          `המיקום נמצא באזור מוגבל סביב ${ap.name} (${d.toFixed(1)} ק"מ). נדרש אישור מוקדם מרשות התעופה האזרחית.`,
        isProhibited:         false,
        isRestricted:         true,
      };
    }
  }

  // Outside all airport zones — general open airspace
  const nearestDisplay = nearestKm < Infinity ? Math.round(nearestKm * 10) / 10 : null;
  const warnings: string[] = [];

  if (nearestKm < 20) {
    warnings.push(`שים לב: ${nearestName} נמצא במרחק ${nearestDisplay} ק"מ`);
  }

  // Israel general drone altitude rules: 50m recreational, up to 100m with permit
  const maxAlt = requestedAlt <= 100 ? 100 : 50;

  return {
    zoneType:             "OPEN",
    recommendation:       "SAFE_TO_FLY",
    maxPermittedAltitude: maxAlt,
    nearestAirportName:   nearestKm < Infinity ? nearestName : null,
    nearestAirportKm:     nearestDisplay,
    requiresPermit:       false,
    restrictions:         [],
    warnings,
    explanation:          "המיקום נמצא במרחב אווירי פתוח. אין מגבלות מיוחדות ידועות. מומלץ לאשר NOTAMs ביום הטיסה.",
    isProhibited:         false,
    isRestricted:         false,
  };
}

// ── Perimeter point generation ────────────────────────────────────────────────
// Generates N equidistant points on the circle of `radiusM` meters around the center.

function perimeterPoints(
  lat: number, lon: number, radiusM: number, n = 8,
): Array<{ lat: number; lon: number }> {
  const R        = 6_371_000; // Earth radius in meters
  const latRad   = lat * Math.PI / 180;
  const pts: Array<{ lat: number; lon: number }> = [];
  for (let i = 0; i < n; i++) {
    const bearing = (i / n) * 2 * Math.PI;
    const dLat    = (radiusM / R) * Math.cos(bearing);
    const dLon    = (radiusM / R) * Math.sin(bearing) / Math.cos(latRad);
    pts.push({
      lat: lat + dLat * 180 / Math.PI,
      lon: lon + dLon * 180 / Math.PI,
    });
  }
  return pts;
}

// Severity order for worst-case comparison
const ZONE_SEVERITY: Record<string, number> = { OPEN: 0, RESTRICTED: 1, PROHIBITED: 2 };

// ── Handler ───────────────────────────────────────────────────────────────────

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const url      = new URL(req.url);
  const pathname = url.pathname;

  console.log("[airspace] method:", req.method, "url:", req.url, "pathname:", pathname);

  // ── GET with lat + lon → airspace check ────────────────────────────────────
  // Routing on query params instead of path — unconditionally correct regardless
  // of how the Supabase relay normalizes req.url. The /check endpoint is the
  // only GET that carries lat/lon, so this discriminator is unambiguous.
  const latParam    = url.searchParams.get("lat");
  const lonParam    = url.searchParams.get("lon");
  const radiusParam = url.searchParams.get("radius");
  const lat         = parseFloat(latParam ?? "");
  const lon         = parseFloat(lonParam ?? "");
  const radiusM     = parseFloat(radiusParam ?? "0");

  if (req.method === "GET" && latParam !== null && lonParam !== null && !isNaN(lat) && !isNaN(lon)) {
    const altitude = parseFloat(url.searchParams.get("altitude") ?? "100");

    // Classify center point
    const centerResult = classifyLocation(lat, lon, altitude);
    let worstResult    = centerResult;

    // If a radius was supplied, also check 8 perimeter points and pick worst-case.
    let boundaryNote: string | null = null;
    if (radiusM > 0 && !isNaN(radiusM)) {
      for (const pt of perimeterPoints(lat, lon, radiusM)) {
        const ptResult = classifyLocation(pt.lat, pt.lon, altitude);
        if ((ZONE_SEVERITY[ptResult.zoneType] ?? 0) > (ZONE_SEVERITY[worstResult.zoneType] ?? 0)) {
          worstResult  = ptResult;
          boundaryNote = `חלק מאזור הטיסה (רדיוס ${Math.round(radiusM)} מ׳) חופף עם ${ptResult.nearestAirportName ?? 'אזור מוגבל'}.`;
        }
      }
    }

    const c = worstResult;

    return json({
      // Fields consumed by check.tsx (CheckResult type)
      zoneType:             c.zoneType,
      recommendation:       c.recommendation,
      maxPermittedAltitude: c.maxPermittedAltitude,
      airspaceStatus:       c.zoneType,
      requiresPermit:       c.requiresPermit,
      restrictions:         c.restrictions,
      warnings:             c.warnings,
      nearestAirportName:   c.nearestAirportName,
      nearestAirportKm:     c.nearestAirportKm,
      explanation:          c.explanation,
      notams:               [],
      sources:              ["CAAI כללי"],
      checkedAt:            new Date().toISOString(),
      usedFallback:         true,
      fallbackReason:       "Geographic rule engine — real CAAI API not connected",
      source:               "Local Rules",
      // Extra fields consumed by analysis.tsx classifyAirspace()
      isProhibited:         c.isProhibited,
      isDangerous:          false,
      isRestricted:         c.isRestricted,
      hasBlockingNotam:     false,
      // Boundary note — set when a perimeter point is in a worse zone than the center
      boundaryNote,
    });
  }

  // ── GET /airspace/permitted-zones ──────────────────────────────────────────
  // ⚠️ TEMPORARY: returns empty list until real zone data is connected.
  if (req.method === "GET" && pathname.endsWith("/permitted-zones")) {
    return json({ zones: [] });
  }

  // ── GET /airspace/notam-search ─────────────────────────────────────────────
  // ⚠️ TEMPORARY: returns empty NOTAM list until real NOTAM source is connected.
  if (req.method === "GET" && pathname.endsWith("/notam-search")) {
    return json({ notams: [] });
  }

  return json({ error: "Not found" }, 404);
});
