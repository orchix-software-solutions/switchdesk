import "server-only";
import { randomUUID } from "node:crypto";
import { createAdminClient } from "./supabase/admin";
import type { Tables } from "./supabase/database";

export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;
export const MAX_FILES_PER_REPLY = 3;
const BUCKET = "attachments";

export type Attachment = Pick<Tables<"ticket_attachments">, "id" | "reply_id" | "name" | "content_type" | "size" | "created_at">;
export type ReadyFile = { name: string; type: string; bytes: Uint8Array };

const starts = (b: Uint8Array, sig: number[], at = 0) => sig.every((v, i) => b[at + i] === v);

// The type comes from the file's first bytes, never from the name or the client's claim.
export function sniffType(b: Uint8Array): string | null {
  if (starts(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (starts(b, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (starts(b, [0x47, 0x49, 0x46, 0x38])) return "image/gif";
  if (starts(b, [0x52, 0x49, 0x46, 0x46]) && starts(b, [0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  if (starts(b, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "application/pdf";
  return null;
}

export function cleanName(name: string) {
  const base = name.split(/[\\/]/).pop() ?? "";
  const clean = [...base.replace(/[\u0000-\u001f\u007f"<>]/g, "").trim()].slice(0, 255).join("");
  return clean || "file";
}

export async function readFile(file: File): Promise<{ ok: true; file: ReadyFile } | { ok: false; error: string }> {
  const name = cleanName(file.name);
  if (file.size === 0) return { ok: false, error: `${name} is empty.` };
  if (file.size > MAX_ATTACHMENT_BYTES) return { ok: false, error: `${name} is over 10 MB.` };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = sniffType(bytes);
  if (!type) return { ok: false, error: `${name} is not a PNG, JPEG, GIF, WebP image or a PDF.` };
  return { ok: true, file: { name, type, bytes } };
}

export async function storeAttachment(
  file: ReadyFile,
  where: { projectId: string; ticketId: string; replyId?: string },
): Promise<Attachment> {
  const admin = createAdminClient();
  const path = `${where.projectId}/${where.ticketId}/${randomUUID()}`;
  const upload = await admin.storage.from(BUCKET).upload(path, file.bytes, { contentType: file.type, upsert: false });
  if (upload.error) throw upload.error;
  const { data, error } = await admin
    .from("ticket_attachments")
    .insert({ ticket_id: where.ticketId, reply_id: where.replyId ?? null, path, name: file.name, content_type: file.type, size: file.bytes.length })
    .select("id, reply_id, name, content_type, size, created_at")
    .single();
  if (error) {
    await admin.storage.from(BUCKET).remove([path]);
    throw error;
  }
  return data;
}

/** Short-lived download links. Call only after confirming the caller owns the ticket. */
export async function signedUrls(paths: string[]) {
  if (!paths.length) return new Map<string, string>();
  const { data, error } = await createAdminClient().storage.from(BUCKET).createSignedUrls(paths, 60 * 60);
  if (error) throw error;
  return new Map(data.filter((d) => d.signedUrl && d.path).map((d) => [d.path!, d.signedUrl!] as const));
}

export async function removeFiles(paths: string[], bucket = BUCKET) {
  if (!paths.length) return;
  const { error } = await createAdminClient().storage.from(bucket).remove(paths);
  if (error) console.error("Attachment cleanup failed", error.name); // ponytail: orphans stay in the bucket; add a sweep job if this ever logs
}
