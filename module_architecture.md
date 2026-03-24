# ABOV — Module Architecture

```mermaid
graph TB
    subgraph App["📱 ABOV App"]
        DASH["🏠 Dashboard"]
        MAP["🗺️ Map & Zones"]
        MISSION["✈️ Mission Planner"]
        AI["🤖 AI Assistant"]
        PROFILE["👤 Profile & Settings"]
    end

    subgraph Core["⚙️ Core / Shared"]
        AUTH["🔐 Auth"]
        THEME["🎨 Theme & i18n"]
        SYNC["🔄 Offline Sync"]
    end

    subgraph Backend["☁️ Supabase Backend"]
        DB["PostgreSQL + PostGIS"]
        VEC["pgvector"]
        EDGE["Edge Functions"]
        STORE["Storage"]
    end

    DASH --> MAP
    DASH --> MISSION
    DASH --> AI
    MISSION --> MAP
    AI --> EDGE
    EDGE --> VEC
    MISSION --> DB
    MAP --> DB
    AUTH --> DB
    PROFILE --> AUTH
    SYNC --> DB
    MISSION --> SYNC
```

---

## Module 1: 🔐 Auth

**Responsibility:** User registration, login, session management, and profile creation.

| Item | Detail |
|---|---|
| **Screens** | `app/auth/login.tsx`, `app/auth/register.tsx` |
| **Services** | `src/services/auth.ts`, `src/services/supabase.ts` |
| **Store** | `src/stores/authStore.ts` |
| **DB Tables** | `auth.users` (Supabase managed), `public.profiles` |
| **Dependencies** | Supabase Auth (email + Google OAuth) |
| **Exposes** | `useAuth()` hook — current user, login/logout/register methods |

---

## Module 2: 🗺️ Map & Zones

**Responsibility:** Map rendering, flight restriction zone display, zone filtering, and geospatial data management.

| Item | Detail |
|---|---|
| **Screens** | `app/(tabs)/map.tsx`, `app/zones/index.tsx` |
| **Components** | `MapView`, `FlightZoneLayer`, `ZoneLegend`, `DroneMarker`, `ZoneCard`, `ZoneFilter` |
| **Services** | `src/services/zones.ts` |
| **Store** | `src/stores/mapStore.ts` |
| **Data** | `assets/data/israel-zones.geojson` (bundled), `public.flight_zones` (DB) |
| **Dependencies** | Mapbox GL (`@rnmapbox/maps`), PostGIS |
| **Exposes** | `useZones()` hook — zone list, filter, check intersection; `<MapView>` component for reuse by Mission Planner |

> [!NOTE]
> This module is consumed by both the Map tab (standalone browsing) and the Mission Planner (embedded map for waypoint placement + compliance overlay).

---

## Module 3: ✈️ Mission Planner

**Responsibility:** Mission creation, waypoint editing, flight parameter configuration, VLOS compliance checks, and mission persistence (local + cloud).

| Item | Detail |
|---|---|
| **Screens** | `app/(tabs)/missions.tsx`, `app/mission/new.tsx`, `app/mission/[id].tsx` |
| **Components** | `MissionCard`, `MissionForm`, `WaypointEditor`, `FlightParamsForm`, `MissionPathLayer` |
| **Services** | `src/services/missions.ts` |
| **Store** | `src/stores/missionStore.ts` |
| **DB Tables** | `public.missions` |
| **Dependencies** | **Map & Zones** module (embeds map, queries zone intersections), **Offline Sync** module |
| **Exposes** | `useMission()` hook — CRUD, compliance status, export (KML/GeoJSON) |

**Key logic:**
- VLOS constraint validation (altitude ≤ 50m rec / 120m commercial, distance ≤ 500m from pilot, daylight only)
- `ST_Intersects(flight_path, zone.geometry)` for zone conflict detection
- Offline-first: SQLite locally → sync to Supabase when online

---

## Module 4: 🤖 AI Regulatory Assistant

**Responsibility:** Chat interface for asking questions about Israeli drone regulations (פמ"ת), RAG-based answer generation with citations and confidence levels.

| Item | Detail |
|---|---|
| **Screen** | `app/(tabs)/assistant.tsx` |
| **Components** | `ChatBubble`, `ChatInput`, `CitationCard`, `SuggestedQuestions`, `ConfidenceBadge` |
| **Services** | `src/services/assistant.ts` |
| **Store** | `src/stores/assistantStore.ts` |
| **Backend** | `supabase/functions/ask-regulation/index.ts` (Edge Function) |
| **DB Tables** | `public.regulation_chunks` (pgvector), `public.assistant_chats` |
| **Tooling** | `scripts/ingest-regulations.ts` (one-time ingestion) |
| **Dependencies** | OpenAI API (embeddings + GPT-4o-mini), pgvector |
| **Exposes** | `useAssistant()` hook — send question, receive structured response, chat history |

**Key logic:**
- **Ingestion:** Parse פמ"ת → chunk by פרק/סעיף → embed → store in pgvector
- **Query:** Embed question → top-5 similarity search → LLM prompt → structured response `{ answer, confidence, citations, suggestedChapters? }`
- **Confidence fallback:** When `confidence === 'low'`, returns chapter guidance instead of a definitive answer
- Requires internet — shows offline message when disconnected

---

## Module 5: 🏠 Dashboard

**Responsibility:** Home screen with summary view, quick actions, and alerts.

| Item | Detail |
|---|---|
| **Screen** | `app/(tabs)/index.tsx` |
| **Dependencies** | **Mission Planner** (recent missions), **Map & Zones** (compliance alerts), **weather service** |
| **Exposes** | Entry point to all other modules via quick-action buttons |

**Content:**
- Recent missions with status badges
- "תכנן טיסה חדשה" quick-action button
- Weather widget for current location
- Compliance alerts (e.g., new zone restrictions)

---

## Module 6: 👤 Profile & Settings

**Responsibility:** User profile management, drone registration, app preferences.

| Item | Detail |
|---|---|
| **Screen** | `app/(tabs)/profile.tsx` |
| **Store** | `src/stores/settingsStore.ts` |
| **DB Tables** | `public.profiles` |
| **Dependencies** | **Auth** module |
| **Exposes** | User preferences (units, map style), pilot license, drone inventory |

---

## Module 7: ⚙️ Core / Shared

**Responsibility:** Cross-cutting concerns used by all other modules.

| Sub-module | Key Files | Purpose |
|---|---|---|
| **Theme** | `src/theme/colors.ts`, `typography.ts`, `spacing.ts` | Design tokens |
| **i18n** | `src/i18n/index.ts`, `src/i18n/he.json` | Hebrew translations, RTL |
| **UI Kit** | `src/components/ui/Button`, `Input`, `Card`, `BottomSheet`, `RTLText` | Reusable UI primitives |
| **Geo Utils** | `src/utils/geo.ts` | GeoJSON helpers, distance calculations |
| **Validation** | `src/utils/validation.ts` | Zod schemas for missions |
| **Offline Sync** | `src/hooks/useOfflineSync.ts` | SQLite ↔ Supabase sync engine |
| **Location** | `src/hooks/useLocation.ts` | GPS location tracking |
| **Types** | `src/types/*.ts` | Shared TypeScript interfaces |

---

## Module Dependency Map

```mermaid
graph LR
    CORE["⚙️ Core/Shared"] 
    AUTH["🔐 Auth"]
    MAP["🗺️ Map & Zones"]
    MISSION["✈️ Mission Planner"]
    AI["🤖 AI Assistant"]
    DASH["🏠 Dashboard"]
    PROFILE["👤 Profile"]

    AUTH --> CORE
    MAP --> CORE
    MISSION --> CORE
    MISSION --> MAP
    AI --> CORE
    DASH --> MISSION
    DASH --> MAP
    DASH --> AI
    PROFILE --> AUTH
    PROFILE --> CORE
```

> Every module depends on **Core/Shared**. Beyond that, the only cross-module dependencies are:
> - **Mission Planner → Map & Zones** (embeds the map, queries zone conflicts)
> - **Dashboard → Mission Planner + Map + AI** (aggregates data from all features)
> - **Profile → Auth** (reads/writes user data)

---

## Implementation Phase Mapping

| Phase | Modules Built | Prerequisite |
|---|---|---|
| **1. Setup** | Core/Shared (theme, i18n, UI kit) | — |
| **2. Auth** | Auth, Profile | Core |
| **3. Map** | Map & Zones | Core |
| **4. Missions** | Mission Planner | Core, Map & Zones |
| **5. AI** | AI Regulatory Assistant | Core, Auth |
| **6. Polish** | Dashboard (final assembly), animations, offline packs | All modules |
