/**
 * normalize — pure, runtime-agnostic parsing of Open-Meteo forecast responses
 * into the app's WeatherResponse shape.
 *
 * Deliberately free of Deno / fetch / globals so it can be imported BOTH by the
 * Edge Function (index.ts, Deno) and by the Jest test suite (Node). This is the
 * single source of truth for how wind_gusts_10m → windGust is parsed, so a
 * regression in gust parsing is caught by a unit test rather than only surfacing
 * on a real device.
 *
 * Gust rule: windGust comes ONLY from the provider's wind_gusts_10m field. It is
 * never derived from wind_speed_10m. When the provider omits it, windGust is null
 * and the conservative missing-data behaviour downstream applies.
 */

export type WeatherPayload = {
  windSpeed: number | null;
  windDirection: number | null;
  windGust: number | null;
  visibility: number | null;
  temperature: number | null;
  condition: string | null;
  humidity: number | null;
  locationName: string;
};

/** WMO Weather Interpretation Code → human-readable condition string */
export function wmoCondition(code: number): string {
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

export function roundedNumberOrNull(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? Math.round(value) : null;
}

/** Parse the `current` block of an Open-Meteo response into the app payload. */
export function normalizeCurrentWeather(data: unknown): WeatherPayload {
  const c = (data as { current?: Record<string, unknown> } | null)?.current ?? {};
  return {
    windSpeed:     roundedNumberOrNull(c.wind_speed_10m),
    windDirection: roundedNumberOrNull(c.wind_direction_10m),
    windGust:      roundedNumberOrNull(c.wind_gusts_10m),
    visibility:    roundedNumberOrNull(c.visibility),
    temperature:   roundedNumberOrNull(c.temperature_2m),
    condition:     typeof c.weather_code === "number" ? wmoCondition(c.weather_code) : null,
    humidity:      roundedNumberOrNull(c.relative_humidity_2m),
    locationName:  "",
  };
}

/**
 * Resolve the hourly index for a requested time string (e.g. "2026-06-29T12:00").
 * Falls back to the requested hour clamped to the available range.
 */
export function resolveForecastIndex(data: unknown, targetTime: string, hour: number): number {
  const time = (data as { hourly?: { time?: string[] } } | null)?.hourly?.time;
  let idx = time?.indexOf(targetTime) ?? -1;
  if (idx < 0) idx = Math.min(hour, (time?.length ?? 1) - 1);
  return idx;
}

/** Parse the `hourly` block of an Open-Meteo response at `idx` into the payload. */
export function normalizeForecastWeather(data: unknown, idx: number): WeatherPayload {
  const h = (data as { hourly?: Record<string, unknown[]> } | null)?.hourly ?? {};
  const code = h.weather_code?.[idx];
  return {
    windSpeed:     roundedNumberOrNull(h.wind_speed_10m?.[idx]),
    windDirection: roundedNumberOrNull(h.wind_direction_10m?.[idx]),
    windGust:      roundedNumberOrNull(h.wind_gusts_10m?.[idx]),
    visibility:    roundedNumberOrNull(h.visibility?.[idx]),
    temperature:   roundedNumberOrNull(h.temperature_2m?.[idx]),
    condition:     typeof code === "number" ? wmoCondition(code) : null,
    humidity:      roundedNumberOrNull(h.relative_humidity_2m?.[idx]),
    locationName:  "",
  };
}

/**
 * Non-sensitive one-line diagnostic describing gust presence and types. Logs no
 * coordinates or PII — only whether the provider returned a gust and what the
 * normalized value/type is. Safe to keep on in production logs.
 */
export function describeGust(rawGust: unknown, normalized: number | null): string {
  const present = rawGust !== undefined && rawGust !== null;
  const normType = normalized === null ? "null" : typeof normalized;
  return `gust: rawPresent=${present} rawType=${typeof rawGust} normalized=${normalized} normalizedType=${normType}`;
}
