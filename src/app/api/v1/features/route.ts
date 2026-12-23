import { createHash } from "node:crypto";
import { apiError, authenticate } from "@/lib/api-auth";
import { createAdminClient } from "@/lib/supabase/admin";

const PAGE = 1000;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Expose-Headers": "ETag, Retry-After",
} as const;

function withCors(response: Response) {
  for (const [name, value] of Object.entries(CORS)) response.headers.set(name, value);
  return response;
}

export function OPTIONS() {
  return new Response(null, {
    status: 204,
    headers: {
      ...CORS,
      "Access-Control-Allow-Methods": "GET, OPTIONS",
      "Access-Control-Allow-Headers": "Authorization, If-None-Match",
      "Access-Control-Max-Age": "600",
      "Cache-Control": "public, max-age=600",
    },
  });
}

function matches(header: string | null, etag: string) {
  if (!header) return false;
  return header.split(",").some((part) => {
    const tag = part.trim().replace(/^W\//, "");
    return tag === "*" || tag === etag;
  });
}

export async function GET(request: Request) {
  const auth = await authenticate(request);
  if (auth instanceof Response) return withCors(auth);

  try {
    const admin = createAdminClient();
    const features: Record<string, boolean> = {};
    for (let from = 0; ; from += PAGE) {
      let query = admin
        .from("project_features")
        .select("enabled, features!inner(key, browser_visible)")
        .eq("project_id", auth.projectId);
      if (auth.kind === "key") query = query.eq("features.browser_visible", true);
      const { data, error } = await query.order("feature_id").range(from, from + PAGE - 1);
      if (error) throw error;
      for (const row of data) features[row.features.key] = row.enabled;
      if (data.length < PAGE) break;
    }

    const sorted = Object.fromEntries(Object.entries(features).sort(([a], [b]) => (a < b ? -1 : 1)));
    const body = JSON.stringify({ features: sorted });
    const etag = `"${createHash("sha256").update(body).digest("hex").slice(0, 32)}"`;
    const headers = {
      ...CORS,
      "Cache-Control": "private, no-cache",
      Vary: "Authorization",
      ETag: etag,
    };
    if (matches(request.headers.get("if-none-match"), etag)) return new Response(null, { status: 304, headers });
    return new Response(body, { headers: { ...headers, "Content-Type": "application/json" } });
  } catch (error) {
    console.error("Feature read failed", (error as { code?: string } | null)?.code ?? "unknown");
    return withCors(apiError("internal_error"));
  }
}
