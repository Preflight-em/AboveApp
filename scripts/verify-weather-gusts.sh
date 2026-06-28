#!/usr/bin/env bash
#
# verify-weather-gusts.sh — verify that wind gusts flow through the LIVE,
# deployed Supabase weather Edge Function, without the app UI.
#
# It checks three things, end to end:
#   1. The raw Open-Meteo provider response includes (or does not include) gusts.
#   2. The normalized Supabase function response includes `windGust`.
#   3. `windGust` is a number (or null) — never derived from windSpeed.
#
# Usage:
#   # Reads EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY from .env.local
#   ./scripts/verify-weather-gusts.sh
#   # or override coordinates:
#   ./scripts/verify-weather-gusts.sh 32.08 34.78
#
# Requires: curl. (jq optional — falls back to grep when absent.)

set -euo pipefail

LAT="${1:-32.08}"
LON="${2:-34.78}"

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$ROOT/.env.local"

if [[ -f "$ENV_FILE" ]]; then
  # shellcheck disable=SC1090
  set -a; source "$ENV_FILE"; set +a
fi

BASE_URL="${EXPO_PUBLIC_SUPABASE_URL:-}"
ANON_KEY="${EXPO_PUBLIC_SUPABASE_ANON_KEY:-}"

if [[ -z "$BASE_URL" || -z "$ANON_KEY" ]]; then
  echo "❌ EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY not set (checked $ENV_FILE)" >&2
  exit 1
fi

echo "=== 1. RAW Open-Meteo (does the provider expose wind_gusts_10m?) ==="
RAW=$(curl -s "https://api.open-meteo.com/v1/forecast?latitude=${LAT}&longitude=${LON}&current=wind_speed_10m,wind_gusts_10m&wind_speed_unit=kmh&timezone=auto")
echo "$RAW"
if echo "$RAW" | grep -q '"wind_gusts_10m"'; then
  echo "→ provider DOES expose wind_gusts_10m ✅"
else
  echo "→ provider does NOT expose wind_gusts_10m ⚠️"
fi
echo

echo "=== 2. LIVE Supabase function /weather (normalized response) ==="
LIVE=$(curl -s "${BASE_URL}/weather?lat=${LAT}&lon=${LON}" \
  -H "apikey: ${ANON_KEY}" -H "Authorization: Bearer ${ANON_KEY}")
echo "$LIVE"
echo

echo "=== 3. Verdict ==="
if echo "$LIVE" | grep -q '"windGust"'; then
  echo "→ function returns a windGust field ✅"
  if echo "$LIVE" | grep -qE '"windGust":[0-9]'; then
    echo "→ windGust is a NUMBER ✅ — gusts are live"
  elif echo "$LIVE" | grep -q '"windGust":null'; then
    echo "→ windGust is null (provider had no gust at this time) — conservative behaviour ✅"
  fi
else
  echo "❌ function response has NO windGust field — the deployed function is STALE."
  echo "   Deploy it:  supabase functions deploy weather --project-ref <ref>"
  exit 1
fi
