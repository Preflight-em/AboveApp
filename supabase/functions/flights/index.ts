/**
 * flights — Edge Function
 *
 * All routing uses query params or request body instead of URL sub-paths.
 * Supabase normalizes req.url to the base function URL (no sub-path), so
 * path-based routing is unreliable. See users/index.ts for the same pattern.
 *
 * Routes:
 *   POST   /flights                               → save a new flight check result
 *   GET    /flights?userId=:id                    → all flights for a user (newest first)
 *   GET    /flights?recent=true[&limit=N]         → most recent flights across all users
 *   GET    /flights?detailId=:id                  → single flight detail
 *   PATCH  /flights  body:{id,action:"rename",name} → rename a flight
 *   PATCH  /flights  body:{flightId,action:"confirmFlight",confirmedAgainstRecommendation} → confirm a flight
 *   DELETE /flights?id=:id                        → delete a flight
 *
 * Response fields are returned in both camelCase (log.tsx) and snake_case
 * (RecentFlightsCard.tsx) so both screens work without frontend changes.
 */


import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { CORS, json } from "../_shared/cors.ts";
import { decideFlightConfirmation, parseConfirmedOnly } from "./confirmation.ts";

const VALID_STATUSES = new Set([
  "SAFE_TO_FLY",
  "FLY_WITH_CAUTION",
  "DO_NOT_FLY",
]);

function getAdmin() {
  return createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false } },
  );
}

/** DB row → dual-cased response (both screens use different key styles) */
function formatFlight(row: Record<string, unknown>) {
  return {
    id:                row.id,
    name:              row.name,
    status:            row.status,
    checkType:         row.check_type,     // camelCase for log.tsx
    check_type:        row.check_type,     // snake_case for RecentFlightsCard
    polygon:           row.polygon,
    // New center+radius fields
    centerLat:         row.center_lat,
    centerLon:         row.center_lon,
    radiusM:           row.radius_m,
    center_lat:        row.center_lat,
    center_lon:        row.center_lon,
    radius_m:          row.radius_m,
    locationName:      row.location_name,  // camelCase for log.tsx
    location_name:     row.location_name,  // snake_case for RecentFlightsCard
    flightDate:        row.flight_date,    // camelCase
    flight_date:       row.flight_date,    // snake_case
    permittedAltitude: row.permitted_altitude,
    log:               row.log,
    flightConfirmed:   row.flight_confirmed === true,
    flightConfirmedAt: row.flight_confirmed_at ?? null,
    confirmedAgainstRecommendation: row.confirmed_against_recommendation === true,
    createdAt:         row.created_at,     // camelCase for log.tsx
    created_at:        row.created_at,     // snake_case for RecentFlightsCard
    updatedAt:         row.updated_at,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const url = new URL(req.url);
  const db  = getAdmin();
  // When true, count/list queries filter `flight_confirmed = true` on the
  // database before returning — see parseConfirmedOnly for the contract.
  const confirmedOnly = parseConfirmedOnly(url.searchParams);

  // ── POST /flights ──────────────────────────────────────────────────────────
  if (req.method === "POST") {
    let body: Record<string, unknown>;
    try { body = await req.json(); }
    catch { return json({ error: "Invalid JSON body" }, 400); }

    if (typeof body.status !== "string" || !VALID_STATUSES.has(body.status)) {
      return json({ error: "status must be SAFE_TO_FLY, FLY_WITH_CAUTION, or DO_NOT_FLY" }, 400);
    }

    const { data, error } = await db
      .from("flights")
      .insert({
        user_id:            body.userId,
        name:               body.locationName ?? null,
        status:             body.status,
        check_type:         body.checkType ?? "immediate",
        polygon:            body.polygon ?? null,
        center_lat:         body.centerLat ?? null,
        center_lon:         body.centerLon ?? null,
        radius_m:           body.radiusM   ?? null,
        location_name:      body.locationName ?? null,
        flight_date:        body.flightDate ?? null,
        permitted_altitude: body.permittedAltitude ?? null,
        log:                body.log ?? null,
      })
      .select()
      .single();

    if (error) {
      console.error("[flights/post]", error);
      return json({ error: error.message }, 500);
    }

    return json(formatFlight(data as Record<string, unknown>), 201);
  }

  // ── GET /flights?userId=:id[&countOnly=true] ──────────────────────────────
  const userId = url.searchParams.get("userId");
  if (req.method === "GET" && userId) {
    // Return only the total row count — no row data transferred
    if (url.searchParams.get("countOnly") === "true") {
      let query = db
        .from("flights")
        .select("*", { count: "exact", head: true })
        .eq("user_id", userId);
      if (confirmedOnly) query = query.eq("flight_confirmed", true);
      const { count, error } = await query;

      if (error) {
        console.error("[flights/count]", error);
        return json({ error: error.message }, 500);
      }

      return json({ count: count ?? 0 });
    }

    const limit = parseInt(url.searchParams.get("limit") ?? "100", 10);
    let query = db
      .from("flights")
      .select("*")
      .eq("user_id", userId);
    if (confirmedOnly) query = query.eq("flight_confirmed", true);
    const { data, error } = await query
      .order("created_at", { ascending: false })
      .limit(Math.min(limit, 100));

    if (error) {
      console.error("[flights/user]", error);
      return json({ error: error.message }, 500);
    }

    return json((data ?? []).map(formatFlight));
  }

  // ── GET /flights?recent=true[&limit=N] ────────────────────────────────────
  if (req.method === "GET" && url.searchParams.get("recent") === "true") {
    const limit = parseInt(url.searchParams.get("limit") ?? "3", 10);
    let query = db
      .from("flights")
      .select("*");
    if (confirmedOnly) query = query.eq("flight_confirmed", true);
    const { data, error } = await query
      .order("created_at", { ascending: false })
      .limit(Math.min(limit, 20));

    if (error) {
      console.error("[flights/recent]", error);
      return json({ error: error.message }, 500);
    }

    return json((data ?? []).map(formatFlight));
  }

  // ── GET /flights?detailId=:id ──────────────────────────────────────────────
  const detailId = url.searchParams.get("detailId");
  if (req.method === "GET" && detailId) {
    const { data, error } = await db
      .from("flights")
      .select("*")
      .eq("id", detailId)
      .single();

    if (error) {
      console.error("[flights/detail]", error);
      return json({ error: error.message }, 500);
    }

    return json(formatFlight(data as Record<string, unknown>));
  }

  // ── PATCH /flights → confirm or rename ─────────────────────────────────────
  if (req.method === "PATCH") {
    let body: {
      id?: string;
      flightId?: string;
      action?: string;
      name?: string;
      confirmedAgainstRecommendation?: boolean;
    };
    try { body = await req.json(); }
    catch { return json({ error: "Invalid JSON body" }, 400); }

    if (body.action === "confirmFlight") {
      if (!body.flightId || typeof body.flightId !== "string") {
        return json({ error: "flightId is required" }, 400);
      }
      if (typeof body.confirmedAgainstRecommendation !== "boolean") {
        return json({ error: "confirmedAgainstRecommendation must be a boolean" }, 400);
      }

      const { data: existing, error: findError } = await db
        .from("flights")
        .select("*")
        .eq("id", body.flightId)
        .maybeSingle();

      if (findError) {
        console.error("[flights/confirm/find]", findError);
        return json({ error: findError.message }, 500);
      }
      if (!existing) return json({ error: "Flight check not found" }, 404);

      const now = new Date().toISOString();
      const decision = decideFlightConfirmation(
        existing,
        body.confirmedAgainstRecommendation,
        now,
      );
      if (!decision.ok) return json({ error: decision.message }, 400);
      if (decision.alreadyConfirmed) {
        return json(formatFlight(existing as Record<string, unknown>));
      }

      const { data: updated, error: updateError } = await db
        .from("flights")
        .update(decision.updates)
        .eq("id", body.flightId)
        .eq("flight_confirmed", false)
        .select()
        .maybeSingle();

      if (updateError) {
        console.error("[flights/confirm/update]", updateError);
        return json({ error: updateError.message }, 500);
      }
      if (updated) return json(formatFlight(updated as Record<string, unknown>));

      // Another request may have won the false→true transition. Return that
      // confirmed row unchanged so concurrent retries remain idempotent.
      const { data: latest, error: latestError } = await db
        .from("flights")
        .select("*")
        .eq("id", body.flightId)
        .maybeSingle();
      if (latestError) return json({ error: latestError.message }, 500);
      if (!latest) return json({ error: "Flight check not found" }, 404);
      if (latest.flight_confirmed !== true) {
        return json({ error: "Flight confirmation could not be completed" }, 409);
      }
      return json(formatFlight(latest as Record<string, unknown>));
    }

    if (!body.id) return json({ error: "id is required" }, 400);
    if (body.action !== "rename") return json({ error: "Not found" }, 404);

    const { data, error } = await db
      .from("flights")
      .update({ name: body.name, updated_at: new Date().toISOString() })
      .eq("id", body.id)
      .select()
      .single();

    if (error) {
      console.error("[flights/rename]", error);
      return json({ error: error.message }, 500);
    }

    return json(formatFlight(data as Record<string, unknown>));
  }

  // ── DELETE /flights?id=:id ─────────────────────────────────────────────────
  const deleteId = url.searchParams.get("id");
  if (req.method === "DELETE" && deleteId) {
    const { error } = await db.from("flights").delete().eq("id", deleteId);

    if (error) {
      console.error("[flights/delete]", error);
      return json({ error: error.message }, 500);
    }

    return json({ success: true });
  }

  return json({ error: "Not found" }, 404);
});
