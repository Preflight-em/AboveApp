/**
 * users — Edge Function
 *
 * Routes:
 *   POST  /users/register   → upsert user by deviceId, return profile
 *   PATCH /users/:id        → update user profile fields
 *
 * Routing on HTTP method alone — robust to any URL format Supabase relay uses.
 * Uses the service-role client to bypass RLS.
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
  const firstName = (row.first_name as string | null) ?? "";
  const lastName  = (row.last_name  as string | null) ?? "";
  const name      = [firstName, lastName].filter(Boolean).join(" ") ||
                    (row.name as string | null) || "";
  return {
    id:                      row.id,
    firstName,
    lastName,
    name,
    email:                   row.email,
    licenseType:             row.license_type,
    droneModel:              row.drone_model,
    droneWeightGrams:        row.drone_weight_grams        ?? null,
    droneRegistrationNumber: row.drone_registration_number ?? null,
    createdAt:               row.created_at,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });

  const pathname = new URL(req.url).pathname;
  const db       = getAdmin();

  console.log("[users] method:", req.method, "url:", req.url);

  // ── POST → register ────────────────────────────────────────────────────────
  if (req.method === "POST") {
    let body: { deviceId?: string };
    try { body = await req.json(); }
    catch { return json({ error: "Invalid JSON body" }, 400); }

    const { deviceId } = body;
    if (!deviceId || typeof deviceId !== "string" || deviceId.trim() === "") {
      return json({ error: "deviceId is required" }, 400);
    }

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
  if (req.method === "PATCH") {
    const id = pathname.split("/").filter(Boolean).pop() ?? "";
    if (!id || id === "users") return json({ error: "User id is required" }, 400);

    let body: Record<string, unknown>;
    try { body = await req.json(); }
    catch { return json({ error: "Invalid JSON body" }, 400); }

    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };

    if (body.firstName !== undefined) {
      updates.first_name = body.firstName;
      // Keep legacy `name` column in sync
      const last = (body.lastName as string | undefined) ?? "";
      updates.name = [body.firstName, last].filter(Boolean).join(" ");
    }
    if (body.lastName  !== undefined) updates.last_name  = body.lastName;
    if (body.email     !== undefined) updates.email      = body.email;
    if (body.licenseType !== undefined) updates.license_type = body.licenseType;
    if (body.droneModel  !== undefined) updates.drone_model  = body.droneModel;
    if (body.droneWeightGrams        !== undefined) updates.drone_weight_grams        = body.droneWeightGrams;
    if (body.droneRegistrationNumber !== undefined) updates.drone_registration_number = body.droneRegistrationNumber;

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
