import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { ConnectPanel } from "@/components/projects/connect";
import { ProjectTabs } from "@/components/projects/tabs";
import { ProjectIcon } from "@/components/project-icon";
import { DeleteProject, EditProjectForm, NewTicketEmails, ProjectLogo } from "@/components/projects/forms";
import { EmptyState, ErrorState } from "@/components/states";
import { buttonVariants } from "@/components/ui/button";
import { TabsContent } from "@/components/ui/tabs";
import { createClient } from "@/lib/supabase/server";
import { formatUtc } from "@/lib/utils";
import { getSecrets, isActive, siteUrl } from "../queries";

export const metadata = { title: "Project" };

export default async function Page({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) notFound();
  const supabase = await createClient();

  const [project, open, total] = await Promise.all([
    supabase.from("projects").select("id, name, description, api_key, notify_new_tickets, logo_path").eq("id", id.data).maybeSingle(),
    supabase.from("tickets").select("id", { count: "exact", head: true }).eq("project_id", id.data).eq("status", "open"),
    supabase.from("tickets").select("id", { count: "exact", head: true }).eq("project_id", id.data),
  ]);
  if (project.error || open.error || total.error)
    return <ErrorState title="Could not load this project" description="Check your connection and try again." />;
  if (!project.data) notFound();
  const p = project.data;

  let secrets: Awaited<ReturnType<typeof getSecrets>>;
  try {
    secrets = await getSecrets([p.id]);
  } catch {
    return <ErrorState title="Could not load this project's credentials" description="Check your connection and try again." />;
  }
  const active = secrets.filter(isActive);
  const expiring = active.find((s) => s.expires_at);
  const current = active.find((s) => !s.expires_at) ?? active[0];
  const used = current?.last_used_at ?? null;
  const openCount = open.count ?? 0;
  const totalCount = total.count ?? 0;

  return (
    <div className="grid gap-4">
      <div className="grid gap-1">
        <Link href="/projects" className="inline-flex min-h-11 items-center text-support text-muted underline underline-offset-4 md:min-h-0">
          All projects
        </Link>
        <div className="flex items-center gap-3">
          <ProjectIcon name={p.name} logoPath={p.logo_path} />
          <h1 className="min-w-0 break-words text-page-title">{p.name}</h1>
        </div>
        {p.description && <p className="text-body text-muted">{p.description}</p>}
      </div>
      <ProjectTabs>
        <TabsContent value="tickets">
          {totalCount === 0 ? (
            <EmptyState
              title="No tickets yet"
              description="Send a test ticket from the Connect tab and it will show up in your inbox."
              action={
                <Link href={`/projects/${p.id}?tab=connect`} className={buttonVariants()}>
                  Open Connect
                </Link>
              }
            />
          ) : (
            <div className="grid justify-items-start gap-3">
              <p className="text-body text-ink">
                {openCount.toLocaleString("en-GB")} open of {totalCount.toLocaleString("en-GB")} {totalCount === 1 ? "ticket" : "tickets"}
              </p>
              <Link href={`/inbox?project=${p.id}`} className={buttonVariants()}>
                Open in inbox
              </Link>
            </div>
          )}
        </TabsContent>
        <TabsContent value="connect">
          <ConnectPanel
            projectId={p.id}
            projectName={p.name}
            apiKey={p.api_key}
            baseUrl={siteUrl()}
            lastFour={current?.last_four ?? null}
            lastUsedAt={used}
            lastUsedLabel={used ? formatUtc(used) : null}
            expiringNote={
              expiring && expiring !== current
                ? `An older secret stops working ${formatUtc(expiring.expires_at!)}${expiring.last_used_at ? ` and was last used ${formatUtc(expiring.last_used_at)}` : ""}.`
                : null
            }
          />
        </TabsContent>
        <TabsContent value="settings" className="grid gap-8">
          <ProjectLogo projectId={p.id} name={p.name} logoPath={p.logo_path} />
          <EditProjectForm id={p.id} name={p.name} description={p.description ?? ""} />
          <NewTicketEmails projectId={p.id} on={p.notify_new_tickets} />
          <DeleteProject id={p.id} name={p.name} ticketCount={totalCount} />
        </TabsContent>
      </ProjectTabs>
    </div>
  );
}
