/**
 * Edge Function parsing tests — the layer that was actually missing gusts on
 * device. These run in Jest (Node) against the same pure module the deployed
 * Deno function imports, so a gust-parsing regression fails CI rather than only
 * surfacing on a real phone.
 */
import {
  normalizeCurrentWeather,
  normalizeForecastWeather,
  resolveForecastIndex,
} from '../normalize';

// Real-shaped Open-Meteo `current` response (Tel Aviv), gusts present.
const CURRENT_WITH_GUSTS = {
  current_units: { wind_gusts_10m: 'km/h' },
  current: {
    time: '2026-06-28T13:45',
    temperature_2m: 29.8,
    relative_humidity_2m: 59,
    wind_speed_10m: 13.0,
    wind_direction_10m: 289,
    wind_gusts_10m: 36.7,
    weather_code: 1,
    visibility: 37540.0,
  },
};

// Same response shape but the provider omitted gusts entirely.
const CURRENT_WITHOUT_GUSTS = {
  current: {
    time: '2026-06-28T13:45',
    temperature_2m: 29.8,
    relative_humidity_2m: 59,
    wind_speed_10m: 13.0,
    wind_direction_10m: 289,
    weather_code: 1,
    visibility: 37540.0,
  },
};

const FORECAST = {
  hourly: {
    time: ['2026-06-29T11:00', '2026-06-29T12:00', '2026-06-29T13:00'],
    temperature_2m: [27, 28, 30],
    relative_humidity_2m: [60, 58, 55],
    wind_speed_10m: [11, 12, 14],
    wind_direction_10m: [280, 285, 290],
    wind_gusts_10m: [30, 41, 45],
    weather_code: [1, 1, 2],
    visibility: [40000, 38000, 35000],
  },
};

describe('weather Edge Function — current parsing', () => {
  test('returns windGust as a number when Open-Meteo returns wind_gusts_10m', () => {
    const payload = normalizeCurrentWeather(CURRENT_WITH_GUSTS);
    expect(payload.windGust).toBe(37); // rounded from 36.7
    expect(typeof payload.windGust).toBe('number');
    expect(payload.windSpeed).toBe(13);
  });

  test('returns windGust: null when gusts are missing', () => {
    const payload = normalizeCurrentWeather(CURRENT_WITHOUT_GUSTS);
    expect(payload.windGust).toBeNull();
    // The rest of the payload is still parsed.
    expect(payload.windSpeed).toBe(13);
    expect(payload.temperature).toBe(30);
  });

  test('never derives windGust from windSpeed', () => {
    const payload = normalizeCurrentWeather(CURRENT_WITHOUT_GUSTS);
    expect(payload.windGust).toBeNull();
    expect(payload.windGust).not.toBe(payload.windSpeed);
  });

  test('tolerates a malformed / empty response without throwing', () => {
    expect(normalizeCurrentWeather(null).windGust).toBeNull();
    expect(normalizeCurrentWeather({}).windGust).toBeNull();
    expect(normalizeCurrentWeather({ current: {} }).windSpeed).toBeNull();
  });
});

describe('weather Edge Function — forecast parsing', () => {
  test('resolves the requested hour index and returns its gust', () => {
    const idx = resolveForecastIndex(FORECAST, '2026-06-29T12:00', 12);
    expect(idx).toBe(1);
    const payload = normalizeForecastWeather(FORECAST, idx);
    expect(payload.windGust).toBe(41);
    expect(typeof payload.windGust).toBe('number');
  });

  test('returns windGust: null when the hourly gust array is absent', () => {
    const noGust = { hourly: { ...FORECAST.hourly, wind_gusts_10m: undefined } };
    const payload = normalizeForecastWeather(noGust, 1);
    expect(payload.windGust).toBeNull();
    expect(payload.windSpeed).toBe(12); // other fields still parsed
  });
});
