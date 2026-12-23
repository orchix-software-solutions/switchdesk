import Link from "next/link";
import { FolderPlus } from "lucide-react";
import { EmptyState, ErrorState } from "@/components/states";
import { buttonVariants } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { formatUtc, initials } from "@/lib/utils";
import { getSecrets, lastUsed } from "./queries";

export const metadata = { title: "Projects" };

export default async function Page() {
  const { data: projects, error } = await (await createClient())
    .from("projects")
    .select("id, name, description, tickets(count)")
    .eq("tickets.status", "open")
    .order("created_at", { ascending: false });

  let secrets: Awaited<ReturnType<typeof getSecrets>> = [];
  let failed = !!error;
  if (projects?.length) {
    try {
      secrets = await getSecrets(projects.map((p) => p.id));
    } catch {
      failed = true;
    }
  }
  if (failed || !projects)
    return <ErrorState title="Could not load your projects" description="Your projects are safe. Check your connection and try again." />;

  const create = (
    <Link href="/projects/new" className={buttonVariants()}>
      {projects.length ? "New project" : "Create your first project"}
    </Link>
  );

  return (
    <div className="grid gap-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-page-title">Projects</h1>
        {projects.length > 0 && create}
      </div>
      {projects.length === 0 ? (
        <EmptyState
          icon={<FolderPlus aria-hidden />}
          title="No projects yet"
          description="A project gets its own API key and secret. Connect it to see its tickets and features here."
          action={create}
        />
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-[repeat(auto-fill,minmax(15rem,1fr))]">
          {projects.map((p) => {
            const open = p.tickets[0]?.count ?? 0;
            const used = lastUsed(secrets.filter((s) => s.project_id === p.id));
            return (
              <li key={p.id}>
                <Link
                  href={`/projects/${p.id}`}
                  className="flex h-full min-h-44 flex-col gap-3 rounded-panel border border-line bg-surface p-4 transition-colors hover:border-control"
                >
                  <span aria-hidden className="grid size-10 place-items-center rounded-control bg-accent text-label font-semibold text-on-accent">
                    {initials(p.name)}
                  </span>
                  <span className="grid min-w-0 gap-0.5">
                    <span className="truncate text-label text-ink">{p.name}</span>
                    {p.description && <span className="line-clamp-2 break-words text-support text-muted">{p.description}</span>}
                  </span>
                  <span className="mt-auto grid gap-0.5 border-t border-line pt-3 text-support text-muted">
                    <span className={open ? "text-ink" : undefined}>
                      {open.toLocaleString("en-GB")} open {open === 1 ? "ticket" : "tickets"}
                    </span>
                    <span>{used ? `Last request ${formatUtc(used)}` : "No requests yet"}</span>
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
