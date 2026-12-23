"use client";

import * as React from "react";
import { FileText, Lock, Paperclip, Send, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { toast } from "@/components/ui/sonner";
import { call } from "@/lib/call";
import { cn, formatUtc } from "@/lib/utils";
import { replyToTicket } from "./actions";
import type { TicketAttachment, TicketDetail } from "./actions";

const MAX_FILES = 3;
const MAX_BYTES = 10 * 1024 * 1024;
const ACCEPT = "image/png,image/jpeg,image/gif,image/webp,application/pdf";

const kb = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

function Files({ files }: { files: TicketAttachment[] }) {
  if (!files.length) return null;
  return (
    <ul className="flex flex-wrap gap-2">
      {files.map((f) => {
        const image = f.content_type.startsWith("image/");
        const inner =
          image && f.url ? (
            // Signed, short-lived storage URLs: next/image would cache and proxy them.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={f.url} alt={f.name} className="size-20 rounded-control border border-line object-cover" />
          ) : (
            <span className="flex max-w-56 items-center gap-2 rounded-control border border-line bg-ground px-3 py-2 text-support">
              <FileText className="size-4 shrink-0 text-muted" aria-hidden />
              <span className="min-w-0 truncate">{f.name}</span>
              <span className="shrink-0 text-muted">{kb(f.size)}</span>
            </span>
          );
        return (
          <li key={f.id}>
            {f.url ? (
              <a href={f.url} target="_blank" rel="noopener noreferrer" title={`${f.name} (${kb(f.size)})`} className="block hover:opacity-80">
                {inner}
              </a>
            ) : (
              <span title="This file could not be loaded. Reload to try again.">{inner}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Entry({
  who,
  at,
  body,
  files,
  tone,
}: {
  who: React.ReactNode;
  at: string;
  body: string;
  files: TicketAttachment[];
  tone: "requester" | "owner" | "note";
}) {
  return (
    <li
      className={cn(
        "grid gap-2 rounded-panel border p-3",
        tone === "requester" && "border-line bg-surface",
        tone === "owner" && "border-accent/30 bg-accent/5",
        tone === "note" && "border-warning/40 bg-warning/10",
      )}
    >
      <p className="flex flex-wrap items-center gap-x-2 text-support text-muted">
        <span className="font-medium text-ink">{who}</span>
        <time dateTime={at}>{formatUtc(at)}</time>
      </p>
      <p className="whitespace-pre-wrap text-body wrap-anywhere">{body}</p>
      <Files files={files} />
    </li>
  );
}

export function Thread({ ticket }: { ticket: TicketDetail }) {
  const filesFor = (replyId: string | null) => ticket.attachments.filter((a) => a.reply_id === replyId);
  return (
    <ol className="grid gap-3" aria-label="Conversation">
      <Entry
        tone="requester"
        who={ticket.requester_name ?? ticket.requester_email}
        at={ticket.created_at}
        body={ticket.message}
        files={filesFor(null)}
      />
      {ticket.replies.map((r) => (
        <Entry
          key={r.id}
          tone={r.internal ? "note" : r.author === "owner" ? "owner" : "requester"}
          who={
            r.internal ? (
              <span className="inline-flex items-center gap-1">
                <Lock className="size-3.5" aria-hidden /> Internal note
              </span>
            ) : r.author === "owner" ? (
              "You"
            ) : (
              ticket.requester_name ?? ticket.requester_email
            )
          }
          at={r.created_at}
          body={r.body}
          files={filesFor(r.id)}
        />
      ))}
    </ol>
  );
}

export function Composer({ ticket, onSent }: { ticket: TicketDetail; onSent: () => void }) {
  const [mode, setMode] = React.useState<"reply" | "note">("reply");
  const [body, setBody] = React.useState("");
  const [files, setFiles] = React.useState<File[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const picker = React.useRef<HTMLInputElement>(null);
  const note = mode === "note";

  function addFiles(list: FileList | null) {
    const picked = [...(list ?? [])];
    const tooBig = picked.find((f) => f.size > MAX_BYTES);
    if (tooBig) setError(`${tooBig.name} is over 10 MB.`);
    else setError(null);
    setFiles((current) => [...current, ...picked.filter((f) => f.size <= MAX_BYTES)].slice(0, MAX_FILES));
    if (picker.current) picker.current.value = "";
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) {
      setError("Write a message.");
      return;
    }
    const form = new FormData();
    form.set("ticketId", ticket.id);
    form.set("body", body);
    form.set("internal", note ? "1" : "0");
    for (const f of files) form.append("files", f);
    setBusy(true);
    setError(null);
    const res = await call(() => replyToTicket(form));
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setBody("");
    setFiles([]);
    if (note) toast.success("Note added", "Only you can see it.");
    else if (res.emailed) toast.success("Reply sent", `Emailed to ${ticket.requester_email}.`);
    else if (!res.emailReady) toast.info("Reply saved", "Email is not set up yet, so it was not emailed. Add RESEND_API_KEY and EMAIL_FROM.");
    else toast.error("Reply saved, email failed", `It was not emailed to ${ticket.requester_email}. Try again later.`);
    if (res.filesFailed) toast.error("Some files were not saved", "Attach them again in a new reply.");
    onSent();
  }

  return (
    <form onSubmit={submit} className={cn("grid gap-3 rounded-panel border p-3", note ? "border-warning/40 bg-warning/5" : "border-line")}>
      <div role="radiogroup" aria-label="Message type" className="flex gap-1 rounded-control bg-ground p-1 text-label">
        {(["reply", "note"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="radio"
            aria-checked={mode === m}
            onClick={() => setMode(m)}
            className={cn(
              "flex min-h-9 flex-1 items-center justify-center gap-1.5 rounded-control px-3 transition-colors",
              mode === m ? "bg-surface text-ink shadow-sm" : "text-muted hover:text-ink",
            )}
          >
            {m === "reply" ? <Send className="size-4" aria-hidden /> : <Lock className="size-4" aria-hidden />}
            {m === "reply" ? "Reply" : "Internal note"}
          </button>
        ))}
      </div>
      <Textarea
        aria-label={note ? "Internal note" : `Reply to ${ticket.requester_email}`}
        placeholder={note ? "Only you will see this note." : `Write to ${ticket.requester_email}…`}
        value={body}
        maxLength={10000}
        rows={4}
        onChange={(e) => setBody(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) e.currentTarget.form?.requestSubmit();
        }}
      />
      {files.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex max-w-60 items-center gap-1.5 rounded-control border border-line bg-surface py-1 pl-2.5 pr-1 text-support">
              <Paperclip className="size-3.5 shrink-0 text-muted" aria-hidden />
              <span className="min-w-0 truncate">{f.name}</span>
              <span className="shrink-0 text-muted">{kb(f.size)}</span>
              <button
                type="button"
                className="grid size-6 place-items-center rounded-control text-muted hover:bg-ground hover:text-ink"
                aria-label={`Remove ${f.name}`}
                onClick={() => setFiles((current) => current.filter((_, j) => j !== i))}
              >
                <X className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="text-support text-danger">
          {error}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <input ref={picker} type="file" accept={ACCEPT} multiple hidden onChange={(e) => addFiles(e.target.files)} />
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={files.length >= MAX_FILES || busy}
          onClick={() => picker.current?.click()}
        >
          <Paperclip aria-hidden /> Attach
        </Button>
        <span className="text-support text-muted max-sm:hidden">Images or PDF, up to 3 × 10 MB</span>
        <Button type="submit" className="ml-auto" disabled={busy} variant={note ? "secondary" : "default"}>
          {note ? <Lock aria-hidden /> : <Send aria-hidden />}
          {busy ? "Saving…" : note ? "Add note" : "Send reply"}
        </Button>
      </div>
    </form>
  );
}
