"use server";

import { refresh } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { MAX_FILES_PER_REPLY, readFile, removeFiles, signedUrls, storeAttachment, type Attachment, type ReadyFile } from "@/lib/attachments";
import { emailConfigured, emailReply, emailStatus } from "@/lib/email";
import { createClient, getOwnerId } from "@/lib/supabase/server";
import type { Tables } from "@/lib/supabase/database";
import { MAX_ATTACHMENT_BYTES } from "@/lib/utils";
import { filtersSchema, likePattern, PRIORITIES, STATUSES } from "./filters";

const LIST_COLUMNS = "id, project_id, number, subject, status, priority, requester_email, created_at";
const DETAIL_COLUMNS =
  "id, project_id, number, subject, message, status, priority, requester_id, requester_name, requester_email, metadata, created_at, updated_at";

export type TicketListItem = Pick<
  Tables<"tickets">,
  "id" | "project_id" | "number" | "subject" | "status" | "priority" | "requester_email" | "created_at"
>;
export type Reply = Pick<Tables<"ticket_replies">, "id" | "author" | "internal" | "body" | "created_at">;
export type TicketAttachment = Attachment & { url: string | null };
export type TicketDetail = Omit<Tables<"tickets">, "idempotency_key"> & {
  replies: Reply[];
  attachments: TicketAttachment[];
};
export type Cursor = { createdAt: string; id: string };

const cursorSchema = z.object({ createdAt: z.iso.datetime({ offset: true }), id: z.uuid() });

const listSchema = z.object({
  filters: filtersSchema,
  cursor: cursorSchema.nullish(),
  limit: z.number().int().min(1).max(250).default(50),
});

const FAILED = { ok: false as const, error: "Switchdesk could not reach the database. Check your connection and try again." };
const SIGNED_OUT = { ok: false as const, error: "Your session has ended. Log in again to continue." };

export async function listTickets(raw: unknown) {
  const parsed = listSchema.safeParse(raw);
  if (!parsed.success) return { ok: false as const, error: "These filters are not valid." };
  if (!(await getOwnerId())) return SIGNED_OUT;

  const { filters, cursor, limit } = parsed.data;
  const supabase = await createClient();
  let query = supabase
    .from("tickets")
    .select(LIST_COLUMNS)
    .order("created_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit + 1);
  if (filters.project) query = query.eq("project_id", filters.project);
  if (filters.status !== "all") query = query.eq("status", filters.status);
  if (filters.priority) query = query.eq("priority", filters.priority);
  if (filters.q) {
    const pattern = likePattern(filters.q);
    query = query.or(`subject.ilike.${pattern},requester_email.ilike.${pattern}`);
  }
  if (cursor) {
    query = query.or(`created_at.lt."${cursor.createdAt}",and(created_at.eq."${cursor.createdAt}",id.lt.${cursor.id})`);
  }

  const { data, error } = await query;
  if (error || !data) return FAILED;
  const tickets = data.slice(0, limit) as TicketListItem[];
  const last = tickets[tickets.length - 1];
  const nextCursor: Cursor | null =
    data.length > limit && last ? { createdAt: last.created_at, id: last.id } : null;
  return { ok: true as const, tickets, nextCursor };
}

export async function getTicket(raw: unknown) {
  const parsed = z.uuid().safeParse(raw);
  if (!parsed.success) return { ok: false as const, missing: true, error: "This ticket does not exist." };
  if (!(await getOwnerId())) return { ...SIGNED_OUT, missing: false };

  const supabase = await createClient();
  const [ticket, replies, files] = await Promise.all([
    supabase.from("tickets").select(DETAIL_COLUMNS).eq("id", parsed.data).maybeSingle(),
    supabase.from("ticket_replies").select("id, author, internal, body, created_at").eq("ticket_id", parsed.data).order("created_at"),
    supabase.from("ticket_attachments").select("id, reply_id, name, content_type, size, created_at, path").eq("ticket_id", parsed.data).order("created_at"),
  ]);
  if (ticket.error || replies.error || files.error) return { ...FAILED, missing: false };
  if (!ticket.data) return { ok: false as const, missing: true, error: "This ticket does not exist or was deleted." };
  // RLS above already proved ownership, so signing these paths is safe.
  let urls = new Map<string, string>();
  try {
    urls = await signedUrls(files.data.map((f) => f.path));
  } catch {}
  const attachments = files.data.map(({ path, ...f }) => ({ ...f, url: urls.get(path) ?? null }));
  return { ok: true as const, ticket: { ...ticket.data, replies: replies.data, attachments } as TicketDetail };
}

const updateSchema = z
  .object({
    id: z.uuid(),
    status: z.enum(STATUSES).optional(),
    priority: z.enum(PRIORITIES).optional(),
  })
  .refine((value) => value.status || value.priority);

export async function updateTicket(raw: unknown) {
  const parsed = updateSchema.safeParse(raw);
  if (!parsed.success) return { ok: false as const, error: "That change is not valid." };
  if (!(await getOwnerId())) return SIGNED_OUT;

  const { id, ...patch } = parsed.data;
  const supabase = await createClient();
  const before = patch.status ? await supabase.from("tickets").select("status").eq("id", id).maybeSingle() : null;
  const { data, error } = await supabase
    .from("tickets")
    .update(patch)
    .eq("id", id)
    .select("id, status, priority, updated_at")
    .maybeSingle();
  if (error) return FAILED;
  if (!data) return { ok: false as const, error: "This ticket no longer exists." };
  const status = patch.status;
  if ((status === "resolved" || status === "closed") && before?.data?.status !== status && emailConfigured()) {
    after(() => emailStatus(id, status));
  }
  refresh();
  return { ok: true as const, ticket: data };
}

const replySchema = z.object({
  ticketId: z.uuid(),
  body: z.string().trim().min(1, "Write a message.").max(10000, "Use 10,000 characters or fewer."),
  internal: z.boolean(),
});

/** Saves a reply or internal note with up to 3 files. Replies are emailed to the requester; notes never are. */
export async function replyToTicket(form: FormData) {
  const parsed = replySchema.safeParse({
    ticketId: form.get("ticketId"),
    body: form.get("body") ?? "",
    internal: form.get("internal") === "1",
  });
  if (!parsed.success) return { ok: false as const, error: parsed.error.issues[0].message };
  if (!(await getOwnerId())) return SIGNED_OUT;

  const uploads = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  if (uploads.length > MAX_FILES_PER_REPLY) return { ok: false as const, error: `Attach up to ${MAX_FILES_PER_REPLY} files.` };
  if (uploads.reduce((sum, f) => sum + f.size, 0) > MAX_ATTACHMENT_BYTES) return { ok: false as const, error: "Attach up to 4 MB in total." };
  const files: ReadyFile[] = [];
  for (const upload of uploads) {
    const ready = await readFile(upload);
    if (!ready.ok) return { ok: false as const, error: ready.error };
    files.push(ready.file);
  }

  const { ticketId, body, internal } = parsed.data;
  const supabase = await createClient();
  const { data: ticket, error: readError } = await supabase.from("tickets").select("id, project_id").eq("id", ticketId).maybeSingle();
  if (readError) return FAILED;
  if (!ticket) return { ok: false as const, error: "This ticket no longer exists." };

  const { data: reply, error } = await supabase
    .from("ticket_replies")
    .insert({ ticket_id: ticket.id, body, internal })
    .select("id")
    .single();
  if (error) return FAILED;

  let filesFailed = false;
  for (const file of files) {
    try {
      await storeAttachment(file, { projectId: ticket.project_id, ticketId: ticket.id, replyId: reply.id });
    } catch {
      filesFailed = true;
    }
  }
  const emailed = !internal && emailConfigured() ? await emailReply(ticket.id, reply.id, body, files) : false;
  refresh();
  return { ok: true as const, emailed, emailReady: emailConfigured(), filesFailed };
}

export async function deleteTicket(raw: unknown) {
  const parsed = z.uuid().safeParse(raw);
  if (!parsed.success) return { ok: false as const, error: "This ticket does not exist." };
  if (!(await getOwnerId())) return SIGNED_OUT;

  const supabase = await createClient();
  const files = await supabase.from("ticket_attachments").select("path").eq("ticket_id", parsed.data);
  if (files.error) return FAILED;
  const { data, error } = await supabase.from("tickets").delete().eq("id", parsed.data).select("id");
  if (error) return FAILED;
  if (!data.length) return { ok: false as const, error: "This ticket was already deleted." };
  await removeFiles(files.data.map((f) => f.path));
  refresh();
  return { ok: true as const };
}
