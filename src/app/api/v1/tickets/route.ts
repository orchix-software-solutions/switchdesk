import { z } from "zod";
import { apiError, authenticate, readJson, zodFields } from "@/lib/api-auth";
import { after } from "next/server";
import { emailConfigured, emailNewTicket } from "@/lib/email";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/database";

const MAX_METADATA_BYTES = 8192;
const MAX_KEY_LENGTH = 255;
const UNSTORABLE = new Set(["23514", "22P05", "22P02", "22021", "22001"]);

const storable = (value: string) => !value.includes("\0") && value.isWellFormed();
const length = (value: string) => [...value].length;

const text = (min: number, max: number, label: string, trim = false) =>
  (trim ? z.string(`${label} is required.`).trim() : z.string(`${label} is required.`))
    .refine(storable, `${label} contains characters that cannot be stored.`)
    .refine((v) => length(v) >= min, min === 1 ? `${label} is required.` : `${label} must be at least ${min} characters.`)
    .refine((v) => length(v) <= max, `${label} must be at most ${max.toLocaleString("en-US")} characters.`);

const optionalText = (label: string) =>
  z.preprocess((v) => v ?? undefined, text(1, 200, label).optional());

const metadata = z
  .record(z.string(), z.unknown(), "Metadata must be a JSON object.")
  .superRefine((value, ctx) => {
    let unstorable = false;
    let json: string;
    try {
      json = JSON.stringify(value, (key, item) => {
        if (!storable(key) || (typeof item === "string" && !storable(item))) unstorable = true;
        return item;
      });
    } catch {
      ctx.addIssue({ code: "custom", message: "Metadata is nested too deeply." });
      return;
    }
    if (unstorable) ctx.addIssue({ code: "custom", message: "Metadata contains characters that cannot be stored." });
    else if (new TextEncoder().encode(json).length > MAX_METADATA_BYTES) {
      ctx.addIssue({ code: "custom", message: "Metadata must be 8 KB or smaller." });
    }
  });

const ticketSchema = z.object({
  subject: text(3, 200, "Subject", true),
  message: text(1, 10000, "Message", true),
  priority: z
    .enum(["low", "normal", "high", "urgent"], "Priority must be low, normal, high or urgent.")
    .default("normal"),
  requester: z.preprocess(
    (v) => v ?? {},
    z.object(
      {
        id: optionalText("Requester id"),
        name: optionalText("Requester name"),
        email: z
          .email("Enter a valid email address.")
          .max(320, "Enter a valid email address.")
          .refine(storable, "Enter a valid email address."),
      },
      "Requester must be an object.",
    ),
  ),
  metadata: z.preprocess((v) => v ?? undefined, metadata.optional()),
});

const COLUMNS = "id, number, status, priority, subject, created_at";

function serialize(ticket: {
  id: string;
  number: number;
  status: string;
  priority: string;
  subject: string;
  created_at: string;
}) {
  return {
    id: ticket.id,
    number: ticket.number,
    status: ticket.status,
    priority: ticket.priority,
    subject: ticket.subject,
    created_at: new Date(ticket.created_at).toISOString(),
  };
}

export async function POST(request: Request) {
  const auth = await authenticate(request, { secretOnly: true });
  if (auth instanceof Response) return auth;

  const rawKey = request.headers.get("idempotency-key");
  const idempotencyKey = rawKey?.trim() ?? null;
  if (idempotencyKey !== null && (!idempotencyKey || length(idempotencyKey) > MAX_KEY_LENGTH)) {
    return apiError("invalid_request", {
      fields: { "Idempotency-Key": `Use 1 to ${MAX_KEY_LENGTH} characters.` },
    });
  }

  const body = await readJson(request);
  if (body instanceof Response) return body;

  const parsed = ticketSchema.safeParse(body.data);
  if (!parsed.success) return apiError("invalid_request", { fields: zodFields(parsed.error) });
  const { subject, message, priority, requester, metadata } = parsed.data;

  const created = (status: number, ticket: Parameters<typeof serialize>[0]) =>
    Response.json(serialize(ticket), { status, headers: { "Cache-Control": "no-store" } });

  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("tickets")
      .insert({
        project_id: auth.projectId,
        subject,
        message,
        priority,
        requester_id: requester.id ?? null,
        requester_name: requester.name ?? null,
        requester_email: requester.email,
        metadata: (metadata ?? {}) as Json,
        idempotency_key: idempotencyKey,
      })
      .select(COLUMNS)
      .single();

    if (!error) {
      // ponytail: after() is best-effort (no retry); move to a queue if missed emails matter
      if (emailConfigured()) after(() => emailNewTicket(data.id));
      return created(201, data);
    }

    if (error.code === "23505" && idempotencyKey) {
      const existing = await admin
        .from("tickets")
        .select(COLUMNS)
        .eq("project_id", auth.projectId)
        .eq("idempotency_key", idempotencyKey)
        .maybeSingle();
      if (existing.error) throw existing.error;
      if (existing.data) return created(200, existing.data);
    }
    if (UNSTORABLE.has(error.code)) {
      return apiError("invalid_request", { message: "The request contains values that cannot be stored." });
    }
    throw error;
  } catch (error) {
    console.error("Ticket creation failed", (error as { code?: string } | null)?.code ?? "unknown");
    return apiError("internal_error");
  }
}
