import { createAdminClient } from "@/lib/supabase/admin";
import { hashSecret, SECRET_PREFIX } from "@/lib/credentials";
import type { ZodError } from "zod";

export const RATE_LIMIT_PER_MINUTE = 120;
export const MAX_BODY_BYTES = 64 * 1024;
const LAST_USED_STALE_MS = 5 * 60 * 1000;

const ERRORS = {
  invalid_json: [400, "The request body is not valid JSON."],
  unauthorized: [401, "The API key or secret is missing or no longer valid."],
  secret_required: [403, "This action needs the API secret, not the API key."],
  not_found: [404, "Not found."],
  too_large: [413, "The request body is over 64 KB."],
  invalid_request: [422, "Check the highlighted fields."],
  rate_limited: [429, "Too many requests. Wait for the time in Retry-After."],
  internal_error: [500, "Switchdesk failed. Try again with the same Idempotency-Key."],
} as const;

export type ApiErrorCode = keyof typeof ERRORS;

export function apiError(
  code: ApiErrorCode,
  init: { message?: string; fields?: Record<string, string>; retryAfter?: number } = {},
) {
  const [status, message] = ERRORS[code];
  const headers: Record<string, string> = { "Cache-Control": "no-store" };
  if (code === "unauthorized") headers["WWW-Authenticate"] = 'Bearer realm="switchdesk"';
  if (code === "rate_limited") headers["Retry-After"] = String(init.retryAfter ?? 60);
  return Response.json(
    { error: { code, message: init.message ?? message, ...(init.fields ? { fields: init.fields } : {}) } },
    { status, headers },
  );
}

export function zodFields(error: ZodError) {
  const fields: Record<string, string> = {};
  for (const issue of error.issues) {
    const path = issue.path.join(".") || "body";
    fields[path] ??= issue.message;
  }
  return fields;
}

export function parseBearer(header: string | null) {
  const match = /^Bearer +(\S+)$/i.exec(header?.trim() ?? "");
  return match ? match[1] : null;
}

export function credentialKind(token: string) {
  const match = /^(sd_key_|sd_secret_)[0-9a-f]{64}$/.exec(token);
  if (!match) return null;
  return match[1] === SECRET_PREFIX ? "secret" : "key";
}

export type ApiAuth = { projectId: string; kind: "key" | "secret" };

async function lookup(token: string, kind: "key" | "secret"): Promise<ApiAuth | null> {
  const admin = createAdminClient();

  if (kind === "key") {
    const { data, error } = await admin.from("projects").select("id").eq("api_key", token).maybeSingle();
    if (error) throw error;
    return data ? { projectId: data.id, kind } : null;
  }

  const { data, error } = await admin
    .from("api_secrets")
    .select("id, project_id, expires_at, last_used_at")
    .eq("secret_hash", hashSecret(token))
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  if (data.expires_at && new Date(data.expires_at).getTime() <= Date.now()) return null;

  if (!data.last_used_at || Date.now() - new Date(data.last_used_at).getTime() > LAST_USED_STALE_MS) {
    const { error: touchError } = await admin
      .from("api_secrets")
      .update({ last_used_at: new Date().toISOString() })
      .eq("id", data.id);
    if (touchError) throw touchError;
  }
  return { projectId: data.project_id, kind };
}

export async function authenticate(
  request: Request,
  options: { secretOnly?: boolean } = {},
): Promise<ApiAuth | Response> {
  const token = parseBearer(request.headers.get("authorization"));
  const kind = token ? credentialKind(token) : null;
  if (!token || !kind) return apiError("unauthorized");

  try {
    const auth = await lookup(token, kind);
    if (!auth) return apiError("unauthorized");

    const { data, error } = await createAdminClient().rpc("rate_limit_hit", {
      p_project_id: auth.projectId,
      p_limit: RATE_LIMIT_PER_MINUTE,
    });
    if (error) throw error;
    const result = data[0];
    if (!result.allowed) return apiError("rate_limited", { retryAfter: result.retry_after });

    if (options.secretOnly && auth.kind !== "secret") return apiError("secret_required");
    return auth;
  } catch (error) {
    console.error("API authentication failed", (error as { code?: string } | null)?.code ?? "unknown");
    return apiError("internal_error");
  }
}

export async function readJson(request: Request): Promise<{ data: unknown } | Response> {
  const declared = Number(request.headers.get("content-length"));
  if (declared > MAX_BODY_BYTES) return apiError("too_large");
  const chunks: Uint8Array[] = [];
  let total = 0;
  const reader = request.body?.getReader();
  while (reader) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_BODY_BYTES) {
      await reader.cancel();
      return apiError("too_large");
    }
    chunks.push(value);
  }
  let text: string;
  try {
    text = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks));
  } catch {
    return apiError("invalid_json");
  }
  try {
    return { data: JSON.parse(text) };
  } catch {
    return apiError("invalid_json");
  }
}
