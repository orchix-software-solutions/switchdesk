import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export const siteUrl = () => (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

export async function getSecrets(ownedProjectIds: string[]) {
  const { data, error } = await createAdminClient()
    .from("api_secrets")
    .select("project_id, last_four, last_used_at, expires_at, created_at")
    .in("project_id", ownedProjectIds)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}

export function lastUsed(rows: { last_used_at: string | null }[]) {
  return rows.reduce<string | null>((latest, r) => (r.last_used_at && (!latest || r.last_used_at > latest) ? r.last_used_at : latest), null);
}

export const isActive = (secret: { expires_at: string | null }) =>
  !secret.expires_at || new Date(secret.expires_at).getTime() > Date.now();
