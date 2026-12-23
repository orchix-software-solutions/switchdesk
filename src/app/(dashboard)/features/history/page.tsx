import Link from "next/link";
import { History } from "lucide-react";
import { describe } from "@/components/features/history";
import { EmptyState, ErrorState } from "@/components/states";
import { createClient, getOwnerId } from "@/lib/supabase/server";
import { formatUtc } from "@/lib/utils";

export const metadata = { title: "Feature history" };

const LIMIT = 100;

export default async function Page() {
  const supabase = await createClient();
  const [ownerId, { data: events, error }] = await Promise.all([
    getOwnerId(),
    supabase
      .from("feature_events")
      .select("id, feature_name, feature_key, action, enabled, actor_id, created_at, projects(name)")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(LIMIT),
  ]);

  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <Link href="/features" className="inline-flex min-h-11 items-center text-support text-muted underline underline-offset-4 md:min-h-0">
          All features
        </Link>
        <h1 className="text-page-title">Feature history</h1>
        <p className="text-support text-muted">The latest {LIMIT} changes across all projects, newest first.</p>
      </div>
      {error || !events ? (
        <ErrorState title="Could not load the history" description="Your features are unchanged. Check your connection and try again." />
      ) : events.length === 0 ? (
        <EmptyState icon={<History aria-hidden />} title="No changes yet" description="When a feature is added, switched, removed or deleted, it shows here." />
      ) : (
        <ol className="divide-y divide-line rounded-panel border border-line bg-surface">
          {events.map((e) => (
            <li key={e.id} className="grid gap-0.5 p-3">
              <p className="break-words text-body text-muted">
                <span className="font-medium text-ink" title={e.feature_key}>
                  {e.feature_name}
                </span>{" "}
                {describe(e, e.projects?.name ?? null)}
              </p>
              <p className="text-support text-muted">
                <time dateTime={e.created_at}>{formatUtc(e.created_at)}</time> · {e.actor_id === ownerId ? "By you" : "By the system"}
              </p>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
