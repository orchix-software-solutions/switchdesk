import type { Tables } from "@/lib/supabase/database";

export type FeatureEvent = Pick<Tables<"feature_events">, "action" | "enabled">;

/** "Invoice export" + describe(...) reads as a sentence. */
export function describe({ action, enabled }: FeatureEvent, project: string | null) {
  const where = project ?? "a project";
  const state = enabled ? "on" : "off";
  switch (action) {
    case "created":
      return "was created";
    case "deleted":
      return "was deleted";
    case "visibility":
      return enabled ? "was made browser-visible" : "is no longer browser-visible";
    case "added":
      return `was added to ${where}, switched ${state}`;
    case "removed":
      return `was removed from ${where}`;
    case "switched":
      return `was switched ${state} in ${where}`;
  }
}
