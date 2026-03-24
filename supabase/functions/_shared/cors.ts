/** Shared CORS headers, JSON helper, and sub-path extractor for all Edge Functions. */

export const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
};

/** Return a JSON response with CORS headers. */
export function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

/**
 * Extract the path segment after the Edge Function name.
 *
 * e.g. for function "airspace" called at /functions/v1/airspace/check:
 *   subPath(req) === "/check"
 *
 * e.g. for function "weather" called at /functions/v1/weather:
 *   subPath(req) === "/"
 */
export function subPath(req: Request): string {
  const { pathname } = new URL(req.url);
  // pathname: /functions/v1/<name>[/rest]
  const stripped = pathname.replace(/^\/functions\/v1\/[^/]+/, "");
  return stripped || "/";
}
