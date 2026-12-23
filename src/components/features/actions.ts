"use server";

import { refresh } from "next/cache";
import { z } from "zod";
import { createClient, getOwnerId } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database";
import { FEATURE_ICON_NAMES } from "./icon-names";

export type Feature = Tables<"features">;
export type FeatureResult =
  | { ok: true; feature: Feature }
  | { ok: false; error: string; fields?: Record<string, string> };
export type ActionResult = { ok: true } | { ok: false; error: string };

const SIGNED_OUT = "Your session has ended. Log in again to continue.";
const UNREACHABLE = "Switchdesk could not reach the database. Check your connection and try again.";

const featureSchema = z.object({
  id: z.uuid().optional(),
  key: z.string().regex(/^[a-z][a-z0-9_]{1,63}$/, "Use 2 to 64 lowercase letters, numbers or underscores, starting with a letter."),
  name: z.string().trim().min(1, "Enter a name.").max(80, "Use 80 characters or fewer."),
  description: z
    .string()
    .trim()
    .max(500, "Use 500 characters or fewer.")
    .transform((value) => value || null),
  browser_visible: z.boolean(),
  icon: z.enum(FEATURE_ICON_NAMES).catch("toggle"),
});

export async function saveFeature(raw: unknown): Promise<FeatureResult> {
  const parsed = featureSchema.safeParse(raw);
  if (!parsed.success) {
    const fields: Record<string, string> = {};
    for (const issue of parsed.error.issues) fields[String(issue.path[0])] ??= issue.message;
    return { ok: false, error: "Check the highlighted fields.", fields };
  }
  const ownerId = await getOwnerId();
  if (!ownerId) return { ok: false, error: SIGNED_OUT };

  const { id, key, ...rest } = parsed.data;
  const supabase = await createClient();
  const query = id
    ? supabase.from("features").update(rest).eq("id", id)
    : supabase.from("features").insert({ owner_id: ownerId, key, ...rest });
  const { data, error } = await query.select().maybeSingle();
  if (error) {
    if (error.code === "23505") {
      return { ok: false, error: "That key is already used.", fields: { key: "You already have a feature with this key." } };
    }
    return { ok: false, error: UNREACHABLE };
  }
  if (!data) return { ok: false, error: "This feature no longer exists." };
  refresh();
  return { ok: true, feature: data };
}

export async function deleteFeature(raw: unknown): Promise<ActionResult> {
  const parsed = z.uuid().safeParse(raw);
  if (!parsed.success) return { ok: false, error: "That feature is not valid." };
  if (!(await getOwnerId())) return { ok: false, error: SIGNED_OUT };

  const supabase = await createClient();
  const { data, error } = await supabase.from("features").delete().eq("id", parsed.data).select("id");
  if (error) return { ok: false, error: UNREACHABLE };
  if (data.length === 0) return { ok: false, error: "This feature was already deleted." };
  refresh();
  return { ok: true };
}

const linkSchema = z.object({
  projectId: z.uuid(),
  featureId: z.uuid(),
  op: z.enum(["add", "set", "remove"]),
  enabled: z.boolean().default(false),
});

export async function setLink(raw: unknown): Promise<ActionResult> {
  const parsed = linkSchema.safeParse(raw);
  if (!parsed.success) return { ok: false, error: "That change is not valid." };
  const ownerId = await getOwnerId();
  if (!ownerId) return { ok: false, error: SIGNED_OUT };

  const { projectId, featureId, op, enabled } = parsed.data;
  const supabase = await createClient();
  const rows = supabase.from("project_features");

  if (op === "add") {
    const { error } = await rows.insert({ project_id: projectId, feature_id: featureId, owner_id: ownerId, enabled });
    if (error && error.code !== "23505") {
      return {
        ok: false,
        error: error.code === "23503" ? "The project or feature no longer exists." : UNREACHABLE,
      };
    }
    refresh();
    return { ok: true };
  }

  const scoped = (op === "set" ? rows.update({ enabled }) : rows.delete()).eq("project_id", projectId).eq("feature_id", featureId);
  const { data, error } = await scoped.select("feature_id");
  if (error) return { ok: false, error: UNREACHABLE };
  if (data.length === 0) {
    return { ok: false, error: "This feature is not added to the project any more. It may have been changed in another tab." };
  }
  refresh();
  return { ok: true };
}
