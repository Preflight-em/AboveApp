# Flight-Check Flow — Product & Implementation Specification

Status: Draft for implementation
Scope: The drone flight-condition check flow (home → check/loading → result → history) and its persistence model.
Last reviewed against repo at branch `main`.

> **No application code is changed by this document.** It defines the target behavior, types, transitions, error states, acceptance criteria, a file-by-file implementation plan grounded in the actual repository, and a manual QA checklist.

---

## 0. Current state of the repository (baseline)

These are the files and behaviors that exist today. The spec builds on them.

| Concern | File | Today |
| --- | --- | --- |
| Home screen | [app/(tabs)/index.tsx](../app/(tabs)/index.tsx) | Stat card labeled **"סה״כ בדיקות"** showing `totalFlightsCount` (count of **all** saved rows). Quick actions: "בדוק עכשיו" / "תכנן טיסה". |
| Loading/check screen | [app/flight/analysis.tsx](../app/flight/analysis.tsx) | Runs per-condition analysis, no back button, depends on `flightStore.center` already being set. Navigates `router.replace('/flight/summary')`. |
| Result screen | [app/flight/summary.tsx](../app/flight/summary.tsx) | Risk verdict + operational data. **Auto-saves** a row to the `flights` table on mount. Action button is "בדוק אזור אחר". No "יצאתי לטיסה". |
| Flight detail | [app/flight/[id].tsx](../app/flight/[id].tsx) | Past check detail + re-check. |
| History | [app/(tabs)/log.tsx](../app/(tabs)/log.tsx) | Lists all saved checks, filterable. |
| Condition evaluation | [src/services/conditionChecks.ts](../src/services/conditionChecks.ts) | `WEATHER_THRESHOLDS`, `evaluateWeatherConditions`, `ConditionResult`, `ConditionStatus`. |
| Risk engine | [src/services/riskEvaluator.ts](../src/services/riskEvaluator.ts) | Override + scored levels (`green`/`yellow`/`red`). |
| Planning state | [src/stores/flightStore.ts](../src/stores/flightStore.ts) | Zustand, `currentAnalysis: FlightCheckResult`, **not persisted**. |
| Result type | [src/types/flight.ts](../src/types/flight.ts) | `FlightCheckResult`, `Coordinate`, `AirspaceCategory`. |
| Risk types | [src/types/risk.ts](../src/types/risk.ts) | `FlightRiskResult` (`OverrideResult` \| `ScoredResult`). |
| Location | [src/utils/ensureLocation.ts](../src/utils/ensureLocation.ts) | `ensureLocation()` → `EnsureLocationResult` with `LocationFailureKind`. |
| Persistence (server) | [supabase/functions/flights/index.ts](../supabase/functions/flights/index.ts) | `flights` table CRUD via Edge Function. Count via `?countOnly=true`. |
| Strings | [src/constants/strings.ts](../src/constants/strings.ts) | Centralized Hebrew strings (partially used). |

### Weather/condition parameters that ACTUALLY exist (do not invent others)

Retrieved from Open-Meteo via `supabase/functions/weather/index.ts` and evaluated in `conditionChecks.ts`:

| Parameter | Source field | Unit | Evaluated in `conditionChecks.ts` |
| --- | --- | --- | --- |
| Wind speed | `wind_speed_10m` → `windSpeed` | km/h | Yes — caution > 20, unsuitable > 35 |
| Wind direction | `wind_direction_10m` → `windDirection` | degrees | Display only (Hebrew label via `wind.ts`) |
| Gusts | — (no source field) | — | Row exists but **always `error` / "המידע לא התקבל"** (no data source) |
| Visibility | `visibility` | meters | Yes — caution < 5000, unsuitable < 1500 |
| Temperature | `temperature_2m` → `temperature` | °C | Yes — caution < 5 or > 40, unsuitable < 0 or > 45 |
| Condition / sky | `weather_code` (WMO) → `condition` | string | Rain + Cloud rows derived via `classifySky()` |
| Humidity | `relative_humidity_2m` → `humidity` | % | Display/advisory only |
| Airspace / regional | `/airspace/check` → `AirspaceCategory` + risk engine | enum | Yes — "regional" condition row |
| NOTAM | part of airspace response → risk override | bool | Feeds risk override + "check NOTAM" reminder |

> The **only** parameters this spec may surface are the ones above. The "gusts" row is retained because it already exists in the UI, but it must be presented honestly as "המידע לא התקבל" until a data source is added.

### Known defects to reconcile during implementation

1. **`status` vs `riskLevel` mismatch.** `summary.tsx` POSTs `riskLevel: data.risk.level` (values `green`/`yellow`/`red`), but `supabase/functions/flights/index.ts` inserts `status: body.status` (undefined) into a `NOT NULL` column. History screens read `status` expecting `SAFE_TO_FLY` / `FLY_WITH_CAUTION` / `DO_NOT_FLY`. The save path must be reconciled (map `risk.level` → a canonical `status`) as part of E.
2. **Two overall-outcome vocabularies exist** (`analysis.tsx` `OVERALL_META` vs `summary.tsx` `verdictLabel`). This spec unifies them (section D.1).

---

## A. Terminology (canonical definitions)

These definitions are normative for the whole spec.

1. **Check** — a persisted record created **whenever the app successfully reaches the result screen** (`summary.tsx`). One reached result ⇒ exactly one check record.
2. **Flight** — a check record that the user has **explicitly confirmed** by pressing **"יצאתי לטיסה"** on the result screen. A flight is *not* a new record; it is a check whose `flightConfirmed` flag becomes `true`.
3. **A check must never automatically count as a flight.** Reaching, viewing, sharing, or re-opening a result never sets `flightConfirmed`. Only the explicit button press does.
4. **A check cannot be counted as a flight more than once.** `flightConfirmed` is a boolean that can only transition `false → true` once; the confirmation action is idempotent and the button is disabled after success.

Derived rule used everywhere: **`totalFlights = count(checks where flightConfirmed === true)`**. There is no separate incrementing counter.

---

## B. Home screen — `app/(tabs)/index.tsx`

### B.1 Replace the total-checks statistic

- The stat card currently labeled **"סה״כ בדיקות"** (`index.tsx` ~line 344) becomes **"סה״כ טיסות"**.

### B.2 Value semantics

- The number must equal the count of persisted checks with `flightConfirmed === true`.
- It must be fetched as a confirmed-only count, never derived from total checks or a local counter.
- New API shape: `GET /flights?userId=:id&countOnly=true&flightConfirmed=true` → `{ count }`.

### B.3 Tap behavior

- Pressing the stat card opens the flight history: `router.push('/(tabs)/log')`.
- The card must be a real, accessible button (see F.3).

### B.4 Check-area copy

Update the main check area copy to:

| Element | New value |
| --- | --- |
| Title | **"בדיקת תנאי טיסה"** |
| Description | **"נבדוק את התנאים במיקום הנוכחי ונציג את רמת ההתאמה לטיסה."** |
| Primary action | **"בדוק תנאי טיסה"** |

- The primary action initiates the check flow into the loading/check screen (`/flight/analysis`). Location acquisition is now owned by the check screen (see C.2), so the primary action no longer needs to block on `ensureLocation` before navigating — it may navigate immediately and let the check screen run the GPS step as checklist item #1. (If keeping pre-navigation location acquisition, it must still satisfy C.2/C.8.)
- The existing "drone required" guard ("יש להוסיף רחפן לפני ביצוע הבדיקה") and the "תכנן טיסה" secondary action are preserved unless they conflict with this spec.

---

## C. Loading / check screen — `app/flight/analysis.tsx`

### C.1 Back button

- A clearly visible back control (icon **plus** the text label, e.g. "חזרה") must be present at the top of the screen at all times.
- Accessibility label: "חזרה למסך הבית" (or equivalent).

### C.2 Returnable during location work

- The back button must remain interactive while location is being acquired and while a location permission/services failure is being shown. The user is never blocked from leaving.
- `Hardware back` (Android) maps to the same handler.

### C.3 Checklist presentation

- The process is presented as a vertical checklist of items, each a row with: leading status icon, text label, optional measured value, and a textual status pill (icon + words — never icon/color alone, see F.2).
- Proposed checklist items (only real steps/parameters):
  1. **מיקום** — GPS acquisition via `ensureLocation()` (critical).
  2. **מרחב אווירי** — `/airspace/check` + risk engine → regional condition (critical for a green result).
  3. **רוח** — wind speed.
  4. **משבים** — gusts (always "המידע לא התקבל"; non-critical).
  5. **גשם / שמיים** — rain & cloud from `condition`.
  6. **ראות** — visibility.
  7. **טמפרטורה** — temperature.

  (Wind direction and humidity are display-only and shown on the result, not as pass/fail checklist rows.)

### C.4 Item states

Each item supports exactly these states (maps to existing `ConditionStatus`):

| State | `ConditionStatus` | Meaning |
| --- | --- | --- |
| pending | `loading` (queued) | not started yet |
| active | `loading` (running) | in progress |
| success | `suitable` | OK |
| warning | `caution` | proceed with care |
| failure | `unsuitable` / `error` | unsuitable, or data not received |

> Note: today `ConditionStatus = 'loading' | 'suitable' | 'caution' | 'unsuitable' | 'error'`. To represent **pending vs active** distinctly, add a `pending` member (see types in section G) or carry a separate per-item `phase`. Either is acceptable; the UI must visibly distinguish "not yet started" from "running now".

### C.5 Non-critical failure isolation

- A failure in a non-critical step (e.g. gusts has no data, or a single weather field is missing) must not abort the run. Remaining steps continue.

### C.6 Critical info blocks green

- If a **critical** input is missing/failed (no location coordinates, or airspace category unavailable), the overall result must **not** be green. The best achievable outcome becomes caution (yellow) or unsuitable (red) per the rules in D and the risk engine's `dataCompleteness: 'partial'` handling.
- "Critical" inputs: device coordinates (without them no check is possible at all → error path, not a result), and airspace/regional classification (without it, no green).

### C.7 Error scenarios the screen must handle

All of these resolve to a deterministic, escapable state — never an infinite spinner:

| Scenario | Source | Behavior |
| --- | --- | --- |
| Denied location permission | `ensureLocation` → `permission_denied` / `permission_blocked` | Show explanatory message; if `canOpenSettings`, show "פתח הגדרות"; keep back button; offer "נסה שוב". No result is produced. |
| Disabled location services | `ensureLocation` → `services_disabled` | Same pattern; prompt to enable location services. |
| Request timeout | `ensureLocation` → `timeout` (12s) | Show timeout message + "נסה שוב"; back available. |
| Position unavailable / invalid | `ensureLocation` → `position_unavailable` / `invalid_coords` / `restricted` | Show generic location-failure message + retry. |
| API failure (weather or airspace) | `api` returns `error` / throws | Mark that checklist item as failure ("המידע לא התקבל"). Weather API failure → `weather.weatherAvailable = false`, run continues. Airspace failure → `airspaceCategory = null` (caps result, blocks green). |
| Partial weather data | some weather fields `null` | Per-parameter rows show "המידע לא התקבל"; risk `dataCompleteness = 'partial'`; result still produced (capped per D). |

### C.8 No infinite loading

- Every async step has a bounded timeout (location already 12s via `POSITION_TIMEOUT_MS`; weather/airspace fetches must have an explicit timeout or rely on `apiClient`'s timeout).
- If all critical steps that can produce a result complete (even with partial/failed non-critical data), the screen advances to the result screen.
- If a critical step fails terminally, the screen shows an error state with retry + back — it does not advance and does not hang.

---

## D. Result screen — `app/flight/summary.tsx`

### D.1 Three overall outcomes (unified vocabulary)

The overall verdict uses **exactly** these labels (replacing the current `summary.tsx` `verdictLabel` and aligning `analysis.tsx` `OVERALL_META`):

| Level | Label |
| --- | --- |
| green | **"התנאים מתאימים לטיסה"** |
| yellow | **"ניתן לטוס בזהירות"** |
| red | **"אין לטוס בתנאים הנוכחיים"** |

The verdict still carries a non-color cue (icon + the text label above).

### D.2 Per-parameter display

Show **every** checked parameter, each with its label, its measured value (or "—" when not received), and a semantic status using exactly these words:

| Semantic status | Maps from `ConditionStatus` |
| --- | --- |
| **"תקין"** | `suitable` |
| **"זהירות"** | `caution` |
| **"לא מתאים"** | `unsuitable` |
| **"המידע לא התקבל"** | `error` |

Parameters shown = the real ones: wind speed, gusts (will be "המידע לא התקבל"), rain/sky, visibility, temperature, regional/airspace. Wind direction and humidity may be shown as supplementary measured values.

### D.3 No color-only status

- Every status must be communicated with **text + icon**, in addition to any color. Color is decorative reinforcement, never the sole signal (see F.2).

### D.4 "מה נשאר באחריותך" section

- Add a section titled **"מה נשאר באחריותך"** (operator responsibility). It consolidates the existing pre-flight reminders and disclaimers, e.g.:
  - בדיקת NOTAM ביום הטיסה (reuse the existing NOTAM reminder content).
  - שמירה על קו ראייה ישיר וגובה מותר.
  - אחריות סופית על ההחלטה היא של המפעיל (reuse the existing non-authoritative disclaimer).
- Existing disclaimer strings should be moved/grouped under this heading rather than duplicated.

### D.5 Primary post-result action "יצאתי לטיסה"

- Add a primary action button **"יצאתי לטיסה"** on the result screen.
- It is enabled only for a check that has a persisted record `id` (see E). Until the check record's `id` is known, the button is disabled (or shows a brief pending state).
- Available regardless of outcome color? **Recommended:** allow confirmation on green and yellow; on red ("אין לטוס") the button should be hidden or disabled, since confirming a flight in unsuitable conditions contradicts the verdict. (Implementation may choose to keep it enabled but this is the recommended default — call it out in PR.)

### D.6 Post-confirmation state

- After "יצאתי לטיסה" succeeds:
  - The button is **replaced or disabled**, and
  - The screen displays **"הטיסה נוספה להיסטוריה ✓"**.
- The action is idempotent: pressing again (or re-mounting the screen for the same confirmed check) does not create a second flight and does not increment counts. The confirmed state is read from the persisted record (`flightConfirmed === true`).

### D.7 Separate "new check" action

- Keep a separate action to start a new check (the existing "בדוק אזור אחר" / "בדוק שוב" semantics). It is visually distinct from "יצאתי לטיסה" and routes back into the check/planning flow. Starting a new check never confirms the current one as a flight.

---

## E. Persistence

### E.1 Record fields

Every completed check is persisted with a stable unique ID and these fields:

| Logical field | Storage (`flights` table) | Notes |
| --- | --- | --- |
| ID | `id` (uuid, existing) | Stable, server-generated. Returned to the client on create. |
| Date & time | `created_at` (existing) | Creation timestamp of the check. |
| Location label | `location_name` (existing) | If available, else null. |
| Coordinates | `center_lat`, `center_lon` (existing) | Stored per the project's current privacy approach (the app already persists coordinates). |
| Overall result | `status` (existing) | Canonical verdict — reconcile `risk.level` → `status` (see defect #1). |
| Parameter results | `log.parameterResults` (jsonb) | **New sub-field**: array of per-parameter `{ key, label, value, status }`. Today `log` stores `weatherSnapshot` + `riskResult`; add the per-parameter results so the result screen can be reconstructed and "unavailable data" is recoverable. |
| Unavailable data | `log.unavailable` (jsonb) | **New sub-field**: list of parameter keys whose status was "המידע לא התקבל". Alternatively derive from `parameterResults`. |
| Confirmed as actual flight | `flight_confirmed` (boolean, default `false`) | **New column.** |
| Flight confirmation timestamp | `flight_confirmed_at` (timestamptz, null) | **New column.** Set when `flight_confirmed` flips to true. |

### E.2 Derivation rule

- `totalFlights` is **derived** as `count(flights where flight_confirmed = true)` for the user. It is never an independent incrementing counter.
- Home "סה״כ טיסות" reads this count.

### E.3 Lifecycle

1. **Check created** — on reaching the result screen, persist the check (this is the existing auto-save in `summary.tsx`, with the field additions above). Capture the returned `id`.
   - Auto-save must remain de-duplicated (the existing `savedKeys` guard) so re-rendering does not create duplicate checks.
2. **Flight confirmed** — pressing "יצאתי לטיסה" issues a confirm request for that `id`:
   - New endpoint: `PATCH /flights` body `{ id, action: "confirmFlight" }` → sets `flight_confirmed = true`, `flight_confirmed_at = now()` only if currently false (idempotent: a second call is a no-op success).
   - On success, the screen shows "הטיסה נוספה להיסטוריה ✓".
3. **Count read** — `GET /flights?userId=:id&countOnly=true&flightConfirmed=true`.

### E.4 Migration

- New migration `supabase/migrations/<timestamp>_add_flight_confirmation.sql`:
  ```sql
  ALTER TABLE public.flights
    ADD COLUMN IF NOT EXISTS flight_confirmed     boolean     NOT NULL DEFAULT false,
    ADD COLUMN IF NOT EXISTS flight_confirmed_at  timestamptz;

  CREATE INDEX IF NOT EXISTS flights_confirmed_idx
    ON public.flights (user_id) WHERE flight_confirmed;
  ```
- Existing rows default to `flight_confirmed = false` — so historical checks are correctly *not* counted as flights.

---

## F. Accessibility & RTL

1. **RTL preserved** — full Hebrew right-to-left layout is maintained on every screen; reuse `src/constants/rtlStyles.ts` patterns. No left-aligned regressions.
2. **Text + icon + color** — every status (checklist item, parameter row, overall verdict) carries a Hebrew text label and an icon, not color alone.
3. **Accessibility labels** — all interactive elements (back button, stat card, "יצאתי לטיסה", "בדיקה חדשה", retry, open-settings) expose `accessibilityRole="button"` and a descriptive `accessibilityLabel`. The confirmed state ("הטיסה נוספה להיסטוריה ✓") is exposed to assistive tech (e.g. `accessibilityLiveRegion` / announced).
4. **Text wrapping** — long Hebrew strings (descriptions, reasons, responsibility section) wrap within their cards; no truncation that hides meaning, no overflow outside card bounds. Verify with the longest strings in this spec.
5. **Visual language preserved** — keep the existing color tokens (`colors.safe/caution/unsafe`), typography, and card styling unless a change is explicitly required by this spec.

---

## G. Suggested TypeScript types

Proposed additions (names indicative; place in `src/types/flight.ts` / `src/services/conditionChecks.ts`).

```ts
// Overall verdict level (already used as OverallLevel)
export type OverallLevel = 'green' | 'yellow' | 'red';

// Per-parameter semantic status as shown on the result screen.
export type ParameterStatus = 'ok' | 'caution' | 'unsuitable' | 'unavailable';
// ok → "תקין", caution → "זהירות", unsuitable → "לא מתאים", unavailable → "המידע לא התקבל"

// Checklist item lifecycle on the check screen.
export type ChecklistPhase = 'pending' | 'active' | 'done';

// One displayed/checked parameter, persisted in log.parameterResults.
export interface ParameterResult {
  key: 'wind' | 'gusts' | 'sky' | 'visibility' | 'temperature' | 'regional';
  label: string;            // Hebrew label, e.g. "רוח"
  value: string | null;     // measured value as display string, null if not received
  status: ParameterStatus;  // mapped from ConditionStatus
}

// Stable persisted check record (client view of a `flights` row).
export interface CheckRecord {
  id: string;                       // stable uuid
  createdAt: string;                // ISO date+time
  locationName: string | null;      // location label if available
  center: Coordinate | null;        // coordinates if permitted by privacy approach
  overall: OverallLevel;            // overall result
  parameterResults: ParameterResult[];
  unavailable: string[];            // parameter keys with status 'unavailable'
  flightConfirmed: boolean;         // confirmed as an actual flight
  flightConfirmedAt: string | null; // confirmation timestamp
}

// Mapping helper (status → Hebrew label) — single source of truth.
export const PARAMETER_STATUS_LABEL: Record<ParameterStatus, string> = {
  ok:          'תקין',
  caution:     'זהירות',
  unsuitable:  'לא מתאים',
  unavailable: 'המידע לא התקבל',
};

export const OVERALL_LABEL: Record<OverallLevel, string> = {
  green:  'התנאים מתאימים לטיסה',
  yellow: 'ניתן לטוס בזהירות',
  red:    'אין לטוס בתנאים הנוכחיים',
};

// Map existing ConditionStatus → ParameterStatus.
// 'loading' should not appear in a persisted/displayed final result.
export function toParameterStatus(s: ConditionStatus): ParameterStatus {
  switch (s) {
    case 'suitable':   return 'ok';
    case 'caution':    return 'caution';
    case 'unsuitable': return 'unsuitable';
    case 'error':      return 'unavailable';
    default:           return 'unavailable';
  }
}
```

API request/response additions:

```ts
// Create check (existing POST /flights) — add to body.log:
// log.parameterResults: ParameterResult[]
// log.unavailable: string[]

// Confirm flight (NEW):
// PATCH /flights  { id: string, action: 'confirmFlight' }
//   → { ...flight, flightConfirmed: true, flightConfirmedAt: string }

// Confirmed count (NEW query param):
// GET /flights?userId=:id&countOnly=true&flightConfirmed=true → { count: number }
```

---

## H. State transitions

### H.1 Check screen (per item)

```
pending ──(step starts)──▶ active ──┬─(value within limits)─▶ success
                                     ├─(value borderline)────▶ warning
                                     ├─(value out of limits)─▶ failure(unsuitable)
                                     └─(no data / API error)─▶ failure(unavailable)
```

- Non-critical `failure` does not stop later items.
- Critical `failure` (location/airspace) routes to the **error state** (no result) for location, or **caps overall at non-green** for airspace.

### H.2 Check screen (screen level)

```
LOADING (running checklist)
   ├─ all critical steps producible ─────────────▶ NAVIGATE → result screen
   ├─ location permission/services/timeout fail ─▶ LOCATION_ERROR (retry / open-settings / back)
   └─ user presses back at any time ─────────────▶ EXIT (no check created)
```

No state leads to an indefinite spinner.

### H.3 Result screen "יצאתי לטיסה" button

```
[record id unknown]  → DISABLED (pending)
[id known, not confirmed] → ENABLED ("יצאתי לטיסה")
   └─ press → CONFIRMING (request in flight)
        ├─ success → CONFIRMED: button replaced/disabled + "הטיסה נוספה להיסטוריה ✓"
        └─ failure → ENABLED again + non-blocking error ("שמירה נכשלה, נסה שוב")
[record already flightConfirmed === true on mount] → CONFIRMED (button already in confirmed state)
```

Idempotency: CONFIRMED is terminal for that record; repeated presses/mounts never add a second flight.

### H.4 Flight count

```
totalFlights := count(flights where flight_confirmed = true for user)
```
Recomputed on home focus; not stored as a mutable counter.

---

## I. Error states (summary table)

| Screen | Condition | User-facing state | Hebrew copy (indicative) | Escape |
| --- | --- | --- | --- | --- |
| Check | permission denied/blocked | location error | "נדרשת גישה למיקום כדי לבדוק תנאי טיסה." + "פתח הגדרות" (if `canOpenSettings`) | back / retry |
| Check | services disabled | location error | "שירותי המיקום כבויים. יש להפעיל אותם ולנסות שוב." | back / retry |
| Check | timeout | location error | "לא הצלחנו לאתר מיקום בזמן. נסה שוב." | back / retry |
| Check | position unavailable/invalid | location error | "לא ניתן לקבל מיקום. בדוק שה-GPS פעיל ונסה שוב." | back / retry |
| Check | weather API failure | item failure (non-critical) | parameter row: "המידע לא התקבל"; result still produced | continues |
| Check | airspace API failure | item failure (critical-for-green) | regional row: "המידע לא התקבל"; result capped (no green) | continues |
| Check | partial weather | mixed item failures | affected rows "המידע לא התקבל"; `dataCompleteness: 'partial'` | continues |
| Result | no `data` in store | full-screen loader fallback | "טוען תוצאה..." | should be brief; if persistently empty, route back |
| Result | confirm request fails | inline error | "שמירה נכשלה, נסה שוב" | retry button stays enabled |
| Home | confirmed-count fetch fails | show last/0 gracefully | (no blocking error) | silent, log only |

---

## J. Acceptance criteria

### Home (`app/(tabs)/index.tsx`)
- [ ] Stat card label reads exactly **"סה״כ טיסות"**.
- [ ] Stat value equals the number of records with `flightConfirmed === true` for the current user (verified by confirming N flights and seeing N).
- [ ] A check that reached a result but was **not** confirmed does **not** increase the number.
- [ ] Tapping the stat card navigates to history (`/(tabs)/log`).
- [ ] Check area shows title "בדיקת תנאי טיסה", description "נבדוק את התנאים במיקום הנוכחי ונציג את רמת ההתאמה לטיסה.", primary action "בדוק תנאי טיסה".
- [ ] Pressing the primary action starts the check flow.

### Check / loading (`app/flight/analysis.tsx`)
- [ ] A visible back control (icon + text) is present at all times, including during location loading and on a location-failure state.
- [ ] Pressing back exits without creating a check.
- [ ] The screen renders a checklist with the real items only (location, airspace, wind, gusts, sky/rain, visibility, temperature).
- [ ] Each item visibly shows pending vs active vs success vs warning vs failure, each with text + icon.
- [ ] Denied permission, disabled services, timeout, API failure, and partial weather each produce a defined state (per section I) — none hang.
- [ ] A non-critical failure (e.g. gusts/no data, single missing weather field) does not stop later steps.
- [ ] Missing critical info (no coords) → error state, no result; airspace unavailable → result reached but never green.
- [ ] The screen always either advances to a result or shows an escapable error — never an infinite spinner.

### Result (`app/flight/summary.tsx`)
- [ ] Overall verdict uses exactly: "התנאים מתאימים לטיסה" / "ניתן לטוס בזהירות" / "אין לטוס בתנאים הנוכחיים".
- [ ] Every checked parameter is listed with label, measured value (or "—"), and one of "תקין" / "זהירות" / "לא מתאים" / "המידע לא התקבל".
- [ ] No status is conveyed by color alone (text + icon present).
- [ ] A section titled "מה נשאר באחריותך" is present and contains operator-responsibility content (NOTAM reminder + disclaimer).
- [ ] A primary "יצאתי לטיסה" action exists.
- [ ] After a successful press, the button is replaced/disabled and "הטיסה נוספה להיסטוריה ✓" is shown.
- [ ] Re-pressing or re-opening the same check does not create a second flight or change the count.
- [ ] A separate "new check" action exists and does not confirm a flight.
- [ ] Reaching this screen creates exactly one persisted check (de-duplicated), with `flightConfirmed` initially false.

### Persistence (`supabase/functions/flights` + migration)
- [ ] New columns `flight_confirmed` (default false) and `flight_confirmed_at` exist.
- [ ] Check record stores id, created_at, location_name, center_lat/lon, status, `log.parameterResults`, `log.unavailable`, `flight_confirmed`, `flight_confirmed_at`.
- [ ] `PATCH /flights {id, action:'confirmFlight'}` sets confirmed=true + timestamp, idempotently.
- [ ] `GET ...&countOnly=true&flightConfirmed=true` returns only confirmed count.
- [ ] `status`/`riskLevel` mismatch (defect #1) is reconciled so saves succeed and history shows the right verdict.

### Accessibility & RTL (all screens)
- [ ] RTL layout intact; no LTR regressions.
- [ ] Status communicated via text + icon (not color alone) everywhere.
- [ ] All interactive elements have `accessibilityRole` + `accessibilityLabel`.
- [ ] Longest Hebrew strings wrap inside their cards without overflow or overlap.
- [ ] Existing visual language preserved except where this spec requires change.

---

## K. File-by-file implementation plan (based on the actual repo)

> Order: data layer first (so the UI has something to read/write), then screens.

1. **`supabase/migrations/<timestamp>_add_flight_confirmation.sql`** *(new)*
   - Add `flight_confirmed boolean not null default false`, `flight_confirmed_at timestamptz`, partial index. (See E.4.)

2. **`supabase/functions/flights/index.ts`** *(edit)*
   - `formatFlight`: expose `flightConfirmed: row.flight_confirmed`, `flightConfirmedAt: row.flight_confirmed_at`.
   - POST: persist `status` derived correctly (reconcile defect #1 — accept `riskLevel`/`status` and normalize); persist `log.parameterResults` / `log.unavailable` (already passes `log` through — just ensure client sends them).
   - GET count: support `flightConfirmed=true` → add `.eq("flight_confirmed", true)`.
   - PATCH: add `action: "confirmFlight"` branch → update `flight_confirmed=true, flight_confirmed_at=now()` where id and not already confirmed; return formatted row.

3. **`src/types/flight.ts`** *(edit)*
   - Add `ParameterStatus`, `ParameterResult`, `CheckRecord`, `OverallLevel` export, `OVERALL_LABEL`, `PARAMETER_STATUS_LABEL` (or place label maps in constants). (See section G.)

4. **`src/services/conditionChecks.ts`** *(edit)*
   - Add `toParameterStatus()` and a `ChecklistPhase`/`pending` concept (or a parallel phase field).
   - Export a helper that converts `ConditionResult[]` → `ParameterResult[]` + `unavailable: string[]` for persistence and result display.

5. **`src/services/api.ts`** (and/or callers) *(edit)*
   - Add a typed `confirmFlight(id)` helper (PATCH) and a `getConfirmedFlightCount(userId)` helper, so screens don't hand-build query strings.

6. **`src/constants/strings.ts`** *(edit)*
   - Add the canonical strings: home stat "סה״כ טיסות", check-area title/description/action, overall verdict labels, parameter status labels, "מה נשאר באחריותך", "יצאתי לטיסה", "הטיסה נוספה להיסטוריה ✓". Update screens to read from here.

7. **`app/(tabs)/index.tsx`** *(edit)*
   - Relabel stat to "סה״כ טיסות"; fetch confirmed-only count; make the card a button → `/(tabs)/log`.
   - Update check-area copy (title/description/primary action) and wire primary action to start the check flow.

8. **`app/flight/analysis.tsx`** *(edit)* — the loading/check screen
   - Add persistent back control (header + Android hardware back), interactive during loading and error.
   - Move/own `ensureLocation()` as checklist item #1 (handle all `LocationFailureKind` → escapable error states).
   - Render checklist with pending/active/success/warning/failure; ensure non-critical isolation and critical-blocks-green; add timeouts; guarantee no infinite spinner.
   - On completion, assemble `parameterResults` + `unavailable` and store on `currentAnalysis`/pass into save.

9. **`app/flight/summary.tsx`** *(edit)* — the result screen
   - Use unified overall labels (D.1).
   - Render every parameter with value + semantic status text (D.2), text+icon only (D.3).
   - Add "מה נשאר באחריותך" section (fold existing NOTAM reminder + disclaimer).
   - Keep auto-save (de-duplicated); capture returned `id`; send `parameterResults`/`unavailable`.
   - Add "יצאתי לטיסה" primary action (enabled once `id` known; recommended hidden/disabled on red); on success replace/disable + show "הטיסה נוספה להיסטוריה ✓"; reflect already-confirmed state on mount.
   - Keep a separate "new check" action.

10. **`app/(tabs)/log.tsx`** & **`app/flight/[id].tsx`** *(edit, optional but recommended)*
    - Surface a "טיסה" indicator for confirmed records; ensure detail view reads `flightConfirmed`. (Not strictly required by the spec, but keeps history consistent.)

11. **`src/stores/flightStore.ts`** *(edit, optional)*
    - If the result screen needs the persisted `id` and confirmed flag across renders, hold `currentCheckId` / `currentConfirmed` here, or thread via route params. Keep planning state behavior otherwise unchanged.

12. **Tests** — extend `src/services/__tests__/` with: `toParameterStatus` mapping, confirmed-count derivation logic, and (if feasible) a reducer/helper test that confirming twice yields one flight.

---

## L. Manual QA checklist

### Setup
- [ ] Fresh install (or cleared storage): home "סה״כ טיסות" shows 0.
- [ ] An existing user with historical (pre-migration) checks shows "סה״כ טיסות" = 0 until they confirm a flight.

### Home
- [ ] Stat card reads "סה״כ טיסות".
- [ ] Tapping the stat card opens history.
- [ ] Check area shows the new title/description/action copy.
- [ ] "בדוק תנאי טיסה" starts the check flow.

### Check / loading — happy path
- [ ] Checklist appears with the real items; items progress pending → active → success/warning.
- [ ] Flow advances to the result screen automatically.

### Check / loading — back & escape
- [ ] Back control is visible and works during loading.
- [ ] Back control is visible and works while a location error is shown.
- [ ] Android hardware back behaves the same.
- [ ] No scenario leaves a spinner spinning indefinitely.

### Check / loading — errors
- [ ] Deny location permission → explanatory error + "פתח הגדרות" (when applicable) + retry; no result created.
- [ ] Turn off location services → services-disabled error + retry.
- [ ] Force a slow/no GPS → timeout error after ~12s + retry.
- [ ] Simulate weather API failure → weather rows show "המידע לא התקבל"; result still reached.
- [ ] Simulate airspace API failure → regional row "המידע לא התקבל"; result reached but **not green**.
- [ ] Simulate partial weather (some fields null) → only affected rows show "המידע לא התקבל"; other steps still run.
- [ ] Gusts row always shows "המידע לא התקבל" and does not block the flow.

### Result
- [ ] Overall verdict is one of the three exact labels.
- [ ] Every parameter row shows label + value (or "—") + one of the four semantic statuses.
- [ ] In grayscale/with color-blind simulation, status is still readable (text + icon).
- [ ] "מה נשאר באחריותך" section present with NOTAM + disclaimer content.
- [ ] "יצאתי לטיסה" visible (per D.5 recommendation for red).
- [ ] Pressing "יצאתי לטיסה" → button becomes disabled/replaced + "הטיסה נוספה להיסטוריה ✓".
- [ ] Go home → "סה״כ טיסות" incremented by exactly 1.
- [ ] Re-open the same check from history → it shows as already confirmed; no extra increment.
- [ ] Reach a result but press only "new check" (never "יצאתי לטיסה") → "סה״כ טיסות" unchanged; the check still appears in history.
- [ ] Reaching the result twice for the same parameters does not create duplicate history rows.

### Persistence
- [ ] A confirmed flight has `flight_confirmed = true` and a `flight_confirmed_at` timestamp in the DB.
- [ ] Confirmed-count query returns only confirmed rows.
- [ ] `log.parameterResults` and `log.unavailable` are populated and reconstructable on the detail screen.

### Accessibility & RTL
- [ ] Every screen is right-to-left; no misaligned text or controls.
- [ ] VoiceOver/TalkBack reads meaningful labels for back, stat card, "יצאתי לטיסה", "new check", retry, open-settings.
- [ ] The confirmation success message is announced to assistive tech.
- [ ] Longest Hebrew strings (description, reasons, responsibility section) wrap inside cards without overflow/overlap, on a small device width.
- [ ] Existing colors/typography/cards look unchanged except where this spec required changes.
```

