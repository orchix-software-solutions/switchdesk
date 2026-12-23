"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, CheckCircle2, Inbox, SearchX, Trash2, XCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "@/components/ui/sonner";
import { call } from "@/lib/call";
import { formatUtc } from "@/lib/utils";
import { EmptyState, ErrorState, Skeleton } from "@/components/states";
import { deleteTicket, getTicket, listTickets, updateTicket } from "./actions";
import { Composer, Thread } from "./thread";
import type { Cursor, TicketDetail, TicketListItem } from "./actions";
import { PRIORITIES, STATUSES, type Filters } from "./filters";

type Project = { id: string; name: string };
type Status = (typeof STATUSES)[number];
type Priority = (typeof PRIORITIES)[number];
type Patch = { status?: Status; priority?: Priority };
type DetailState = { id: string; ticket: TicketDetail | null; missing: boolean } | null;

const STATUS_LABEL: Record<Status, string> = {
  open: "Open",
  in_progress: "In progress",
  resolved: "Resolved",
  closed: "Closed",
};
const PRIORITY_LABEL: Record<Priority, string> = { low: "Low", normal: "Normal", high: "High", urgent: "Urgent" };

function statusVariant(status: Status) {
  return status === "open" ? "accent" : "neutral";
}

function priorityVariant(priority: Priority) {
  return priority === "urgent" ? "danger" : priority === "high" ? "warning" : "neutral";
}

function Time({ value }: { value: string }) {
  return (
    <time dateTime={value}>{formatUtc(value)}</time>
  );
}

function filtersHref(filters: Filters) {
  const params = new URLSearchParams();
  if (filters.project) params.set("project", filters.project);
  if (filters.status !== "open") params.set("status", filters.status);
  if (filters.priority) params.set("priority", filters.priority);
  if (filters.q) params.set("q", filters.q);
  const query = params.toString();
  return query ? `/inbox?${query}` : "/inbox";
}

export function InboxView({
  projects,
  filters,
  initial,
  initialDetail,
}: {
  projects: Project[];
  filters: Filters;
  initial: { tickets: TicketListItem[]; nextCursor: Cursor | null } | null;
  initialDetail: TicketDetail | null;
}) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const selectedId = searchParams.get("ticket");
  const [navigating, startNavigation] = React.useTransition();
  const [seen, setSeen] = React.useState(initial);
  const [tickets, setTickets] = React.useState(initial?.tickets ?? []);
  const [cursor, setCursor] = React.useState(initial?.nextCursor ?? null);
  const [loadFailed, setLoadFailed] = React.useState(initial === null);
  const [refreshFailed, setRefreshFailed] = React.useState(false);
  const [loadingMore, setLoadingMore] = React.useState(false);
  const [detail, setDetail] = React.useState<DetailState>(
    initialDetail ? { id: initialDetail.id, ticket: initialDetail, missing: false } : null,
  );
  const projectNames = React.useMemo(() => new Map(projects.map((p) => [p.id, p.name])), [projects]);
  const hasFilters = Boolean(filters.project || filters.priority || filters.q || filters.status !== "open");

  if (initial !== seen) {
    setSeen(initial);
    setTickets(initial?.tickets ?? []);
    setCursor(initial?.nextCursor ?? null);
    setLoadFailed(initial === null);
    setRefreshFailed(false);
  }

  const latest = React.useRef(filters);
  const searchRef = React.useRef<HTMLInputElement>(null);
  const paneHeading = React.useRef<HTMLHeadingElement>(null);
  const focusTarget = React.useRef<"pane" | string | null>(null);
  React.useEffect(() => {
    latest.current = filters;
  }, [filters]);

  const go = (next: Partial<Filters>) => {
    const typed = searchRef.current?.value.trim() || undefined;
    latest.current = { ...latest.current, q: typed, ...next };
    const href = filtersHref(latest.current);
    startNavigation(() => router.push(href));
  };

  React.useEffect(() => {
    const target = focusTarget.current;
    if (!target) return;
    if (target === "pane" && selectedId && detail?.ticket?.id === selectedId) paneHeading.current?.focus();
    else if (target !== "pane" && !selectedId) document.getElementById(`ticket-${target}`)?.focus();
    else return;
    focusTarget.current = null;
  }, [selectedId, detail]);

  React.useEffect(() => {
    if (!selectedId || detail?.id === selectedId) return;
    let stale = false;
    void call(() => getTicket(selectedId)).then((res) => {
      if (stale) return;
      setDetail(res.ok ? { id: selectedId, ticket: res.ticket, missing: false } : { id: selectedId, ticket: null, missing: res.missing });
    });
    return () => {
      stale = true;
    };
  }, [selectedId, detail?.id]);

  const refresh = React.useEffectEvent(async () => {
    const res = await call(() => listTickets({ filters, limit: Math.min(250, Math.max(50, tickets.length)) }));
    if (!res.ok) {
      setRefreshFailed(true);
      return;
    }
    setRefreshFailed(false);
    setLoadFailed(false);
    setTickets(res.tickets);
    setCursor(res.nextCursor);
    if (selectedId) {
      const fresh = await call(() => getTicket(selectedId));
      if (fresh.ok) setDetail({ id: selectedId, ticket: fresh.ticket, missing: false });
    }
  });

  React.useEffect(() => {
    let last = Date.now();
    const onFocus = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < 3000) return;
      last = Date.now();
      void refresh();
    };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, []);

  async function loadMore() {
    if (!cursor) return;
    setLoadingMore(true);
    const res = await call(() => listTickets({ filters, cursor }));
    setLoadingMore(false);
    if (!res.ok) {
      toast.error("Could not load more tickets", res.error);
      return;
    }
    setTickets((current) => {
      const seen = new Set(current.map((t) => t.id));
      return [...current, ...res.tickets.filter((t) => !seen.has(t.id))];
    });
    setCursor(res.nextCursor);
  }

  function selectHref(id: string | null) {
    const params = new URLSearchParams(searchParams.toString());
    if (id) params.set("ticket", id);
    else params.delete("ticket");
    const query = params.toString();
    return query ? `/inbox?${query}` : "/inbox";
  }

  function select(id: string | null) {
    focusTarget.current = id ? "pane" : selectedId;
    window.history.pushState(null, "", selectHref(id));
  }

  function applyPatch(id: string, patch: Patch) {
    setTickets((current) => current.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    setDetail((current) => (current?.ticket?.id === id ? { ...current, ticket: { ...current.ticket, ...patch } } : current));
  }

  async function change(ticket: TicketDetail, patch: Patch, undoing = false) {
    const previous: Patch = {};
    if (patch.status) previous.status = ticket.status;
    if (patch.priority) previous.priority = ticket.priority;
    applyPatch(ticket.id, patch);
    const res = await call(() => updateTicket({ id: ticket.id, ...patch }));
    if (!res.ok) {
      applyPatch(ticket.id, previous);
      toast.error("Ticket not changed", `${res.error} Ticket ${ticket.number} still has its previous values.`);
      return;
    }
    applyPatch(ticket.id, patch);
    const summary = [
      patch.status && `status is ${STATUS_LABEL[patch.status]}`,
      patch.priority && `priority is ${PRIORITY_LABEL[patch.priority]}`,
    ]
      .filter(Boolean)
      .join(" and ");
    if (undoing) {
      toast.success("Change undone", `Ticket ${ticket.number}: ${summary}.`);
      return;
    }
    toast.success("Ticket updated", `Ticket ${ticket.number}: ${summary}.`, {
      action: { label: "Undo", onClick: () => void change({ ...ticket, ...patch }, previous, true) },
      duration: 8000,
    });
  }

  async function reloadDetail(id: string) {
    const fresh = await call(() => getTicket(id));
    if (fresh.ok) setDetail({ id, ticket: fresh.ticket, missing: false });
  }

  function removed(ticket: TicketDetail) {
    setTickets((current) => current.filter((t) => t.id !== ticket.id));
    select(null);
    toast.success("Ticket deleted", `Ticket ${ticket.number} and its files were deleted.`);
  }

  const projectOptions = (
    <Select value={filters.project ?? "all"} onValueChange={(v) => go({ project: v === "all" ? undefined : v })}>
      <SelectTrigger aria-label="Project">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="all">All projects</SelectItem>
        {projects.map((p) => (
          <SelectItem key={p.id} value={p.id}>
            {p.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  if (projects.length === 0) {
    return (
      <EmptyState
        icon={<Inbox />}
        title="No projects yet"
        description="Tickets arrive from your projects. Create one to get an API key and start receiving tickets."
        action={
          <Button asChild>
            <Link href="/projects/new">Create your first project</Link>
          </Button>
        }
      />
    );
  }

  const detailPane = !selectedId ? (
    <p className="hidden rounded-panel border border-line p-8 text-center text-support text-muted md:block">
      Select a ticket to read it.
    </p>
  ) : !detail || detail.id !== selectedId ? (
    <div role="status" className="grid gap-3">
      <span className="sr-only">Loading ticket</span>
      <Skeleton className="h-8 w-2/3" />
      <Skeleton className="h-4 w-1/3" />
      <Skeleton className="h-32" />
    </div>
  ) : detail.ticket ? (
    <TicketPane
      ticket={detail.ticket}
      project={projectNames.get(detail.ticket.project_id) ?? "Unknown project"}
      headingRef={paneHeading}
      onBack={() => select(null)}
      onChange={(patch) => void change(detail.ticket!, patch)}
      onReload={() => void reloadDetail(detail.ticket!.id)}
      onDeleted={() => removed(detail.ticket!)}
    />
  ) : detail.missing ? (
    <EmptyState
      title="Ticket not found"
      description="It may have been deleted along with its project."
      action={
        <Button variant="secondary" onClick={() => select(null)}>
          Back to tickets
        </Button>
      }
    />
  ) : (
    <ErrorState title="Could not load this ticket" onRetry={() => setDetail(null)} />
  );

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className={selectedId ? "max-md:hidden" : undefined}>
        <h1 className="mb-4 text-page-title">Inbox</h1>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_repeat(3,11rem)]">
          <form
            role="search"
            className="flex gap-2"
            key={filters.q ?? ""}
            onSubmit={(e) => {
              e.preventDefault();
              go({ q: String(new FormData(e.currentTarget).get("q") ?? "").trim() || undefined });
            }}
          >
            <Input
              ref={searchRef}
              name="q"
              type="search"
              aria-label="Search subject or requester email"
              placeholder="Search subject or email"
              maxLength={100}
              defaultValue={filters.q ?? ""}
            />
            <Button type="submit" variant="secondary">
              Search
            </Button>
          </form>
          {projectOptions}
          <Select value={filters.status} onValueChange={(v) => go({ status: v as Filters["status"] })}>
            <SelectTrigger aria-label="Status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {STATUS_LABEL[s]}
                </SelectItem>
              ))}
              <SelectItem value="all">All statuses</SelectItem>
            </SelectContent>
          </Select>
          <Select
            value={filters.priority ?? "any"}
            onValueChange={(v) => go({ priority: v === "any" ? undefined : (v as Priority) })}
          >
            <SelectTrigger aria-label="Priority">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="any">Any priority</SelectItem>
              {PRIORITIES.map((p) => (
                <SelectItem key={p} value={p}>
                  {PRIORITY_LABEL[p]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-[minmax(20rem,26rem)_minmax(0,1fr)] md:items-start">
        <section aria-label="Tickets" aria-busy={navigating} className={selectedId ? "max-md:hidden" : undefined}>
          {refreshFailed && (
            <div role="alert" className="mb-3 flex items-center justify-between gap-3 rounded-panel border border-danger p-3 text-support">
              <span>Could not refresh. These tickets may be out of date.</span>
              <Button size="sm" variant="secondary" onClick={() => void refresh()}>
                Try again
              </Button>
            </div>
          )}
          {loadFailed ? (
            <ErrorState
              title="Could not load tickets"
              description="Your tickets are safe. Check your connection and try again."
              onRetry={() => void refresh()}
            />
          ) : tickets.length === 0 ? (
            hasFilters ? (
              <EmptyState
                icon={<SearchX />}
                title="No tickets match"
                description="Try a different search or remove a filter."
                action={
                  <Button variant="secondary" onClick={() => startNavigation(() => router.push("/inbox"))}>
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon={<Inbox />}
                title="No open tickets"
                description="Nothing needs attention. To check the connection, send a test ticket from a project's Connect tab."
                action={
                  <div className="flex flex-wrap justify-center gap-2">
                    <Button variant="secondary" onClick={() => startNavigation(() => router.push("/inbox?status=all"))}>
                      Show all tickets
                    </Button>
                    <Button asChild variant="secondary">
                      <Link href={projects.length === 1 ? `/projects/${projects[0].id}?tab=connect` : "/projects"}>
                        Send a test ticket
                      </Link>
                    </Button>
                  </div>
                }
              />
            )
          ) : (
            <>
              <ul className={`divide-y divide-line rounded-panel border border-line bg-surface ${navigating ? "opacity-60" : ""}`}>
                {tickets.map((t) => (
                  <li key={t.id}>
                    <a
                      id={`ticket-${t.id}`}
                      href={selectHref(t.id)}
                      aria-current={t.id === selectedId ? "true" : undefined}
                      onClick={(e) => {
                        if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
                        e.preventDefault();
                        select(t.id);
                      }}
                      className={`grid min-h-11 grid-cols-1 gap-1 px-4 py-3 hover:bg-ground ${t.id === selectedId ? "bg-ground shadow-[inset_3px_0_0_var(--color-accent)]" : ""}`}
                    >
                      <span className="line-clamp-2 text-label text-ink wrap-anywhere">{t.subject}</span>
                      <span className="truncate text-support text-muted">
                        #{t.number} · {projectNames.get(t.project_id) ?? "Unknown project"} · {t.requester_email}
                      </span>
                      <span className="flex flex-wrap items-center gap-2 text-support text-muted">
                        <Badge variant={statusVariant(t.status)}>{STATUS_LABEL[t.status]}</Badge>
                        {t.priority !== "normal" && (
                          <Badge variant={priorityVariant(t.priority)}>{PRIORITY_LABEL[t.priority]} priority</Badge>
                        )}
                        <Time value={t.created_at} />
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
              {cursor ? (
                <Button variant="secondary" className="mt-3 w-full" disabled={loadingMore} onClick={() => void loadMore()}>
                  {loadingMore ? "Loading" : "Load more tickets"}
                </Button>
              ) : (
                <p className="mt-3 text-center text-support text-muted">End of list. {tickets.length} shown.</p>
              )}
            </>
          )}
        </section>

        <section aria-label="Ticket" className={`md:sticky md:top-6 md:max-h-[calc(100dvh-3rem)] md:overflow-y-auto ${selectedId ? "" : "max-md:hidden"}`}>
          {detailPane}
        </section>
      </div>
    </div>
  );
}

function TicketPane({
  ticket,
  project,
  headingRef,
  onBack,
  onChange,
  onReload,
  onDeleted,
}: {
  ticket: TicketDetail;
  project: string;
  headingRef: React.Ref<HTMLHeadingElement>;
  onBack: () => void;
  onChange: (patch: Patch) => void;
  onReload: () => void;
  onDeleted: () => void;
}) {
  const hasMetadata = Object.keys(ticket.metadata as object).length > 0;
  return (
    <article className="grid gap-4 rounded-panel border border-line bg-surface p-4 md:p-6">
      <Button variant="ghost" size="sm" className="w-fit md:hidden" onClick={onBack}>
        <ArrowLeft aria-hidden /> Back to tickets
      </Button>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid min-w-0 gap-1">
          <h2 ref={headingRef} tabIndex={-1} className="text-section wrap-anywhere outline-none">
            {ticket.subject}
          </h2>
          <p className="text-support text-muted">
            Ticket #{ticket.number} · {project} · <Time value={ticket.created_at} />
          </p>
        </div>
        <div className="flex items-center gap-1">
          {ticket.status !== "resolved" && ticket.status !== "closed" && (
            <Button size="sm" variant="secondary" onClick={() => onChange({ status: "resolved" })}>
              <CheckCircle2 aria-hidden /> Resolve
            </Button>
          )}
          {ticket.status !== "closed" && (
            <Button size="sm" variant="ghost" onClick={() => onChange({ status: "closed" })}>
              <XCircle aria-hidden /> Close
            </Button>
          )}
          <DeleteTicket ticket={ticket} onDeleted={onDeleted} />
        </div>
      </header>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-1">
          <Label htmlFor="ticket-status">Status</Label>
          <Select value={ticket.status} onValueChange={(v) => onChange({ status: v as Status })}>
            <SelectTrigger id="ticket-status">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {STATUSES.map((s) => (
                <SelectItem key={s} value={s}>
                  {STATUS_LABEL[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="grid gap-1">
          <Label htmlFor="ticket-priority">Priority</Label>
          <Select value={ticket.priority} onValueChange={(v) => onChange({ priority: v as Priority })}>
            <SelectTrigger id="ticket-priority">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PRIORITIES.map((p) => (
                <SelectItem key={p} value={p}>
                  {PRIORITY_LABEL[p]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
      <dl className="grid gap-1 text-support">
        <div className="flex gap-2">
          <dt className="text-muted">Requester</dt>
          <dd className="break-all">
            {ticket.requester_name ? `${ticket.requester_name}, ` : ""}
            {ticket.requester_email}
          </dd>
        </div>
        {ticket.requester_id && (
          <div className="flex gap-2">
            <dt className="text-muted">Requester ID</dt>
            <dd className="break-all font-mono">{ticket.requester_id}</dd>
          </div>
        )}
      </dl>
      <Thread ticket={ticket} />
      {hasMetadata && (
        <section aria-label="Extra data" className="grid gap-1">
          <h3 className="text-label">Extra data</h3>
          <pre className="max-h-64 overflow-auto rounded-control border border-line bg-ground p-3 font-mono text-support whitespace-pre-wrap break-all">
            {JSON.stringify(ticket.metadata, null, 2)}
          </pre>
        </section>
      )}
      <Composer ticket={ticket} onSent={onReload} />
    </article>
  );
}

function DeleteTicket({ ticket, onDeleted }: { ticket: TicketDetail; onDeleted: () => void }) {
  const [open, setOpen] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  async function confirm() {
    setBusy(true);
    setError(null);
    const res = await call(() => deleteTicket(ticket.id));
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setOpen(false);
    onDeleted();
  }
  return (
    <Dialog open={open} onOpenChange={(next) => !busy && (setOpen(next), setError(null))}>
      <Button
        size="icon"
        variant="ghost"
        className="text-muted hover:text-danger"
        aria-label={`Delete ticket ${ticket.number}`}
        title="Delete ticket"
        onClick={() => setOpen(true)}
      >
        <Trash2 aria-hidden />
      </Button>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete ticket #{ticket.number}?</DialogTitle>
          <DialogDescription>
            This permanently deletes the ticket, its {ticket.replies.length} {ticket.replies.length === 1 ? "reply" : "replies"} and{" "}
            {ticket.attachments.length} {ticket.attachments.length === 1 ? "file" : "files"}. The requester is not told.
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-support text-danger">
            {error}
          </p>
        )}
        <DialogFooter>
          <DialogClose asChild>
            <Button variant="secondary" disabled={busy}>
              Cancel
            </Button>
          </DialogClose>
          <Button variant="destructive" disabled={busy} onClick={() => void confirm()}>
            {busy ? "Deleting…" : "Delete ticket"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
