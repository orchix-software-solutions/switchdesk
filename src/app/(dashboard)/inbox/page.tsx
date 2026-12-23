import { InboxView } from "@/components/inbox/inbox-view";
import { getTicket, listTickets } from "@/components/inbox/actions";
import { ErrorState } from "@/components/states";
import { filtersSchema } from "@/components/inbox/filters";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Inbox" };

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams;
  const filters = filtersSchema.parse({
    project: first(params.project),
    status: first(params.status),
    priority: first(params.priority),
    q: first(params.q),
  });
  const ticketId = first(params.ticket);

  const supabase = await createClient();
  const [projects, list, detail] = await Promise.all([
    supabase.from("projects").select("id, name").order("name"),
    listTickets({ filters }),
    ticketId ? getTicket(ticketId) : null,
  ]);

  if (projects.error || !projects.data) {
    return <ErrorState title="Could not load your projects" description="Your data is safe. Check your connection and try again." />;
  }

  return (
    <InboxView
      projects={projects.data}
      filters={filters}
      initial={list.ok ? { tickets: list.tickets, nextCursor: list.nextCursor } : null}
      initialDetail={detail?.ok ? detail.ticket : null}
    />
  );
}
