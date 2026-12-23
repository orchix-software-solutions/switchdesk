import "server-only";
import { siteUrl } from "@/app/(dashboard)/projects/queries";
import { createAdminClient } from "./supabase/admin";
import type { ReadyFile } from "./attachments";

export const emailConfigured = () => Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

type Mail = {
  to: string;
  subject: string;
  text: string;
  fromName: string;
  replyTo?: string | null;
  key: string; // Resend idempotency key: a retried call never sends twice
  files?: ReadyFile[];
};

const oneLine = (s: string) => s.replace(/[\r\n]+/g, " ").trim();
const senderName = (s: string) => s.replace(/[^\p{L}\p{N} .,&'_-]/gu, "").trim().slice(0, 60) || "Support";

/** Sends one plain-text email through Resend. Never throws; returns whether Resend accepted it. */
export async function sendEmail(mail: Mail): Promise<boolean> {
  if (!emailConfigured()) return false;
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
        "Idempotency-Key": mail.key.slice(0, 256),
      },
      body: JSON.stringify({
        from: `${senderName(mail.fromName)} <${process.env.EMAIL_FROM}>`,
        to: [mail.to],
        subject: oneLine(mail.subject).slice(0, 250),
        text: mail.text,
        ...(mail.replyTo ? { reply_to: [mail.replyTo] } : {}),
        ...(mail.files?.length
          ? { attachments: mail.files.map((f) => ({ filename: f.name, content: Buffer.from(f.bytes).toString("base64") })) }
          : {}),
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) console.error("Email not sent", res.status);
    return res.ok;
  } catch (error) {
    console.error("Email not sent", (error as Error).name);
    return false;
  }
}

async function load(ticketId: string) {
  const admin = createAdminClient();
  const { data: t, error } = await admin
    .from("tickets")
    .select("id, project_id, number, subject, message, requester_name, requester_email")
    .eq("id", ticketId)
    .maybeSingle();
  if (error || !t) return null;
  const { data: p } = await admin.from("projects").select("name, owner_id, notify_new_tickets").eq("id", t.project_id).maybeSingle();
  if (!p) return null;
  const { data: owner } = await admin.auth.admin.getUserById(p.owner_id);
  return { t, p, ownerEmail: owner.user?.email ?? null };
}

const greet = (name: string | null) => (name ? `Hi ${name},` : "Hi,");

/** New ticket: confirmation to the requester, and an alert to the owner unless turned off for the project. */
export async function emailNewTicket(ticketId: string) {
  const ctx = await load(ticketId);
  if (!ctx) return;
  const { t, p, ownerEmail } = ctx;
  const jobs = [
    sendEmail({
      to: t.requester_email,
      fromName: p.name,
      replyTo: ownerEmail,
      key: `ticket/${t.id}/received`,
      subject: `We received your request #${t.number}: ${t.subject}`,
      text: `${greet(t.requester_name)}\n\nThanks for getting in touch. We have your request and will reply to this email address.\n\nYour message:\n\n${t.message}\n\n— ${p.name}`,
    }),
  ];
  if (p.notify_new_tickets && ownerEmail) {
    jobs.push(
      sendEmail({
        to: ownerEmail,
        fromName: "Switchdesk",
        replyTo: t.requester_email,
        key: `ticket/${t.id}/owner`,
        subject: `New ticket #${t.number} in ${p.name}: ${t.subject}`,
        text: `${t.requester_name ? `${t.requester_name} <${t.requester_email}>` : t.requester_email} wrote:\n\n${t.message}\n\nOpen it in Switchdesk: ${siteUrl()}/inbox?ticket=${t.id}`,
      }),
    );
  }
  await Promise.all(jobs);
}

export async function emailReply(ticketId: string, replyId: string, body: string, files: ReadyFile[]) {
  const ctx = await load(ticketId);
  if (!ctx) return false;
  const { t, p, ownerEmail } = ctx;
  return sendEmail({
    to: t.requester_email,
    fromName: p.name,
    replyTo: ownerEmail,
    key: `reply/${replyId}`,
    subject: `Re: ${t.subject} [#${t.number}]`,
    text: `${body}\n\n— ${p.name}\n\nReply to this email to answer.`,
    files,
  });
}

export async function emailStatus(ticketId: string, status: "resolved" | "closed") {
  const ctx = await load(ticketId);
  if (!ctx) return;
  const { t, p, ownerEmail } = ctx;
  await sendEmail({
    to: t.requester_email,
    fromName: p.name,
    replyTo: ownerEmail,
    key: `ticket/${t.id}/${status}/${Date.now()}`,
    subject: `Your request #${t.number} is ${status}: ${t.subject}`,
    text:
      status === "resolved"
        ? `${greet(t.requester_name)}\n\nWe have marked your request "${t.subject}" as resolved. If anything still is not working, reply to this email.\n\n— ${p.name}`
        : `${greet(t.requester_name)}\n\nYour request "${t.subject}" is now closed. Thanks for getting in touch.\n\n— ${p.name}`,
  });
}
