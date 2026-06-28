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
 *   { windSpeed, windDirection, windGust, visibility, temperature, condition, humidity, locationName }
 *
 * The response shape and gust parsing live in ./normalize.ts (pure, unit-tested).
 * windGust is taken ONLY from Open-Meteo's wind_gusts_10m — never derived from
 * wind_speed_10m. Missing gust → windGust: null.
 */

import { CORS, json, subPath } from "../_shared/cors.ts";
import {
  describeGust,
  normalizeCurrentWeather,
  normalizeForecastWeather,
  resolveForecastIndex,
  type WeatherPayload,
} from "./normalize.ts";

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
        `&hourly=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code,visibility` +
        `&wind_speed_unit=kmh&timezone=auto&forecast_days=4`;

      console.log("[weather] forecast Open-Meteo URL:", apiUrl);

      const res = await fetch(apiUrl);
      if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
      const data = await res.json();

      const idx = resolveForecastIndex(data, targetTime, hour);
      const rawGust = data?.hourly?.wind_gusts_10m?.[idx];
      const payload: WeatherPayload = normalizeForecastWeather(data, idx);

      console.log(
        "[weather] forecast hasGustsArray:",
        Array.isArray(data?.hourly?.wind_gusts_10m),
        describeGust(rawGust, payload.windGust),
      );
      return json(payload);
    }

    // ── Current conditions ────────────────────────────────────────────────────
    const apiUrl =
      `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code,visibility` +
      `&wind_speed_unit=kmh&timezone=auto`;

    console.log("[weather] current Open-Meteo URL:", apiUrl);

    const res = await fetch(apiUrl);
    if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
    const data = await res.json();

    const rawGust = data?.current?.wind_gusts_10m;
    const payload: WeatherPayload = normalizeCurrentWeather(data);

    console.log(
      "[weather] current hasGustField:",
      data?.current != null && "wind_gusts_10m" in data.current,
      describeGust(rawGust, payload.windGust),
    );
    return json(payload);
  } catch (err) {
    console.error("[weather]", err);
    return json({ error: "Failed to fetch weather data" }, 502);
  }
});
