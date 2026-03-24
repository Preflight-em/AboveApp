/**
 * weather — Edge Function
 *
 * Routes:
 *   GET /weather?lat=&lon=           → current conditions
 *   GET /weather/forecast?lat=&lon=&date=&hour=  → hourly forecast
 *
 * Data source: Open-Meteo (https://open-meteo.com) — free, no API key.
 *
 * Response shape (both routes):
 *   { windSpeed, windDirection, visibility, temperature, condition, humidity, locationName }
 */

import { CORS, json, subPath } from "../_shared/cors.ts";

/** WMO Weather Interpretation Code → human-readable condition string */
function wmoCondition(code: number): string {
  if (code === 0)              return "Clear";
  if (code <= 3)               return "Partly Cloudy";
  if (code <= 9)               return "Fog";
  if (code <= 19)              return "Drizzle";
  if (code <= 29)              return "Rain";
  if (code <= 39)              return "Snow";
  if (code <= 49)              return "Fog";
  if (code <= 59)              return "Drizzle";
  if (code <= 69)              return "Rain";
  if (code <= 79)              return "Snow";
  if (code <= 84)              return "Rain Showers";
  if (code <= 99)              return "Thunderstorm";
  return "Unknown";
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const url    = new URL(req.url);
  const lat    = parseFloat(url.searchParams.get("lat") ?? "");
  const lon    = parseFloat(url.searchParams.get("lon") ?? "");
  const path   = subPath(req);

  if (isNaN(lat) || isNaN(lon)) {
    return json({ error: "lat and lon query params are required" }, 400);
  }

  try {
    // ── Forecast (future date + hour) ────────────────────────────────────────
    if (path === "/forecast") {
      const dateParam  = url.searchParams.get("date");
      const hour       = parseInt(url.searchParams.get("hour") ?? "12", 10);
      const targetDate = dateParam ? new Date(dateParam) : new Date();
      const dateStr    = targetDate.toISOString().slice(0, 10);
      // Open-Meteo hourly time strings look like "2024-06-15T14:00"
      const targetTime = `${dateStr}T${String(hour).padStart(2, "0")}:00`;

      const apiUrl =
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
        `&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,weather_code,visibility` +
        `&wind_speed_unit=kmh&timezone=auto&forecast_days=4`;

      const res = await fetch(apiUrl);
      if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
      const data = await res.json();

      let idx = (data.hourly?.time as string[] | undefined)?.indexOf(targetTime) ?? -1;
      if (idx < 0) idx = Math.min(hour, (data.hourly?.time?.length ?? 1) - 1);

      return json({
        windSpeed:     Math.round(data.hourly.wind_speed_10m?.[idx]         ?? 0),
        windDirection: data.hourly.wind_direction_10m?.[idx]                ?? null,
        visibility:    Math.round(data.hourly.visibility?.[idx]             ?? 10_000),
        temperature:   Math.round(data.hourly.temperature_2m?.[idx]         ?? 20),
        condition:     wmoCondition(data.hourly.weather_code?.[idx]         ?? 0),
        humidity:      Math.round(data.hourly.relative_humidity_2m?.[idx]   ?? 50),
        locationName:  "",
      });
    }

    // ── Current conditions ────────────────────────────────────────────────────
    const apiUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,weather_code,visibility` +
      `&wind_speed_unit=kmh&timezone=auto`;

    const res = await fetch(apiUrl);
    if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
    const data = await res.json();
    const c    = data.current;

    return json({
      windSpeed:     Math.round(c.wind_speed_10m             ?? 0),
      windDirection: c.wind_direction_10m                    ?? null,
      visibility:    Math.round(c.visibility                 ?? 10_000),
      temperature:   Math.round(c.temperature_2m             ?? 20),
      condition:     wmoCondition(c.weather_code             ?? 0),
      humidity:      Math.round(c.relative_humidity_2m       ?? 50),
      locationName:  "",
    });
  } catch (err) {
    console.error("[weather]", err);
    return json({ error: "Failed to fetch weather data" }, 502);
  }
});
