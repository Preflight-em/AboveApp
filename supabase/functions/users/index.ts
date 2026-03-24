/**
 * users — Edge Function
 *
 * Routes:
 *   POST  /users/register          → upsert user by deviceId, return profile
 *   PATCH /users/:id               → update user profile fields
 *
 * Routing strategy: method-based, NOT path-based.
 * Supabase may normalize req.url to the function base URL (no sub-path),
 * making pathname.endsWith("/register") fail. Routing on HTTP method alone
 * is unconditionally correct regardless of URL format.
 *
 * Uses the Supabase service-role client to bypass RLS.
 * SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are auto-injected by the runtime.
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { CORS, json } from "../_shared/cors.ts";

function getAdmin() {
  return createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );
}

/** DB row → camelCase response */
function formatUser(row: Record<string, unknown>) {
  return {
    id:          row.id,
    name:        row.name,
    email:       row.email,
    licenseType: row.license_type,
    droneModel:  row.drone_model,
    createdAt:   row.created_at,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const pathname = new URL(req.url).pathname;
  const db       = getAdmin();

  console.log("[users] method:", req.method, "url:", req.url, "pathname:", pathname);

  // ── POST → register ────────────────────────────────────────────────────────
  // Routing on method alone — robust to any URL format the Supabase relay uses.
  // The users function has exactly one POST endpoint: register.
  if (req.method === "POST") {
    let body: { deviceId?: string };
    try { body = await req.json(); }
    catch { return json({ error: "Invalid JSON body" }, 400); }

    const { deviceId } = body;
    if (!deviceId || typeof deviceId !== "string" || deviceId.trim() === "") {
      return json({ error: "deviceId is required" }, 400);
    }

    // Idempotent upsert: same deviceId always returns the same user record.
    const { data, error } = await db
      .from("users")
      .upsert(
        { device_id: deviceId.trim(), updated_at: new Date().toISOString() },
        { onConflict: "device_id", ignoreDuplicates: false },
      )
      .select()
      .single();

    if (error) {
      console.error("[users/register]", error);
      return json({ error: error.message }, 500);
    }

    return json(formatUser(data as Record<string, unknown>));
  }

  // ── PATCH → update user ────────────────────────────────────────────────────
  // Extract the UUID from the path (last non-empty segment).
  // Works for: /functions/v1/users/<id>, /users/<id>, or /<id>.
  if (req.method === "PATCH") {
    const id = pathname.split("/").filter(Boolean).pop() ?? "";
    if (!id || id === "users") return json({ error: "User id is required" }, 400);

    let body: Record<string, unknown>;
    try { body = await req.json(); }
    catch { return json({ error: "Invalid JSON body" }, 400); }

    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.name        !== undefined) updates.name         = body.name;
    if (body.email       !== undefined) updates.email        = body.email;
    if (body.licenseType !== undefined) updates.license_type = body.licenseType;
    if (body.droneModel  !== undefined) updates.drone_model  = body.droneModel;

    const { data, error } = await db
      .from("users")
      .update(updates)
      .eq("id", id)
      .select()
      .single();

    if (error) {
      console.error("[users/patch]", error);
      return json({ error: error.message }, 500);
    }

    return json(formatUser(data as Record<string, unknown>));
  }

  return json({ error: "Not found" }, 404);
});
