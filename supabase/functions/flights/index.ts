/**
 * flights — Edge Function
 *
 * Routes:
 *   POST   /flights                  → save a new flight check result
 *   GET    /flights/user/:userId     → all flights for a user (newest first)
 *   GET    /flights/recent?limit=N   → most recent flights across all users
 *   GET    /flights/detail/:id       → single flight detail
 *   PATCH  /flights/:id/rename       → rename a flight
 *   DELETE /flights/:id              → delete a flight
 *
 * Response fields are returned in both camelCase (log.tsx) and snake_case
 * (RecentFlightsCard.tsx) so both screens work without frontend changes.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { CORS, json, subPath } from "../_shared/cors.ts";

function getAdmin() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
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
    center_lat:        row.center_lat,
    center_lon:        row.center_lon,
    radius_m:          row.radius_m,
    locationName:      row.location_name,  // camelCase for log.tsx
    location_name:     row.location_name,  // snake_case for RecentFlightsCard
    flightDate:        row.flight_date,    // camelCase
    flight_date:       row.flight_date,    // snake_case
    permittedAltitude: row.permitted_altitude,
    log:               row.log,
    createdAt:         row.created_at,     // camelCase for log.tsx
    created_at:        row.created_at,     // snake_case for RecentFlightsCard
    updatedAt:         row.updated_at,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const url  = new URL(req.url);
  const path = subPath(req);    // e.g. "/user/abc", "/recent", "/abc/rename", "/abc"
  const db   = getAdmin();

  // ── POST /flights ──────────────────────────────────────────────────────────
  if (req.method === "POST" && path === "/") {
    let body: Record<string, unknown>;
    try { body = await req.json(); }
    catch { return json({ error: "Invalid JSON body" }, 400); }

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

  // ── GET /flights/user/:userId ──────────────────────────────────────────────
  const userMatch = path.match(/^\/user\/(.+)$/);
  if (req.method === "GET" && userMatch) {
    const userId = userMatch[1];
    const { data, error } = await db
      .from("flights")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(100);

    if (error) {
      console.error("[flights/user]", error);
      return json({ error: error.message }, 500);
    }

    return json((data ?? []).map(formatFlight));
  }

  // ── GET /flights/recent ────────────────────────────────────────────────────
  if (req.method === "GET" && (path === "/recent" || path.startsWith("/recent?"))) {
    const limit = parseInt(url.searchParams.get("limit") ?? "3", 10);
    const { data, error } = await db
      .from("flights")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(Math.min(limit, 20));

    if (error) {
      console.error("[flights/recent]", error);
      return json({ error: error.message }, 500);
    }

    return json((data ?? []).map(formatFlight));
  }

  // ── GET /flights/detail/:id ────────────────────────────────────────────────
  const detailMatch = path.match(/^\/detail\/(.+)$/);
  if (req.method === "GET" && detailMatch) {
    const id = detailMatch[1];
    const { data, error } = await db
      .from("flights")
      .select("*")
      .eq("id", id)
      .single();

    if (error) {
      console.error("[flights/detail]", error);
      return json({ error: error.message }, 500);
    }

    return json(formatFlight(data as Record<string, unknown>));
  }

  // ── PATCH /flights/:id/rename ──────────────────────────────────────────────
  const renameMatch = path.match(/^\/(.+)\/rename$/);
  if (req.method === "PATCH" && renameMatch) {
    const id = renameMatch[1];
    let body: { name?: string };
    try { body = await req.json(); }
    catch { return json({ error: "Invalid JSON body" }, 400); }

    const { data, error } = await db
      .from("flights")
      .update({ name: body.name, updated_at: new Date().toISOString() })
      .eq("id", id)
      .select()
      .single();

    if (error) {
      console.error("[flights/rename]", error);
      return json({ error: error.message }, 500);
    }

    return json(formatFlight(data as Record<string, unknown>));
  }

  // ── DELETE /flights/:id ────────────────────────────────────────────────────
  const deleteMatch = path.match(/^\/([^/]+)$/);
  if (req.method === "DELETE" && deleteMatch) {
    const id = deleteMatch[1];
    const { error } = await db.from("flights").delete().eq("id", id);

    if (error) {
      console.error("[flights/delete]", error);
      return json({ error: error.message }, 500);
    }

    return json({ success: true });
  }

  return json({ error: "Not found" }, 404);
});
