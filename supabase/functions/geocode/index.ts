/**
 * geocode — Edge Function
 *
 * Routes:
 *   GET /geocode/reverse?lat=&lon=  → reverse geocode to address
 *
 * Data source: Nominatim (OpenStreetMap) — free, no API key.
 * Adding a custom User-Agent per Nominatim usage policy.
 */

import { CORS, json } from "../_shared/cors.ts";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const url = new URL(req.url);
  const lat = parseFloat(url.searchParams.get("lat") ?? "");
  const lon = parseFloat(url.searchParams.get("lon") ?? "");

  if (isNaN(lat) || isNaN(lon)) {
    return json({ error: "lat and lon are required" }, 400);
  }

  try {
    const apiUrl =
      `https://nominatim.openstreetmap.org/reverse` +
      `?lat=${lat}&lon=${lon}&format=json&accept-language=he,en`;

    const res = await fetch(apiUrl, {
      headers: {
        "User-Agent": "AboveApp/1.0 (preflight-hq drone planning app)",
        "Accept-Language": "he,en",
      },
    });

    if (!res.ok) throw new Error(`Nominatim ${res.status}`);
    const data = await res.json();

    const addr    = data.address ?? {};
    const city    = addr.city ?? addr.town ?? addr.village ?? addr.county ?? "";
    const street  = addr.road ?? addr.pedestrian ?? "";
    const country = addr.country ?? "";

    return json({
      address: [street, city].filter(Boolean).join(", ") || (data.display_name?.split(",")[0] ?? ""),
      city,
      state:   addr.state ?? "",
      country,
    });
  } catch (err) {
    console.error("[geocode/reverse]", err);
    // Fall through — caller shows coordinates instead
    return json({ address: null, city: null, state: null }, 200);
  }
});
