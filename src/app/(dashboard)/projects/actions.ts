"use server";

import { randomUUID } from "node:crypto";
import { refresh } from "next/cache";
import { z } from "zod";
import { zodFields } from "@/lib/api-auth";
import { generateApiKey, generateApiSecret } from "@/lib/credentials";
import { readFile, removeFiles } from "@/lib/attachments";
import { setCurrentProject } from "@/lib/current-project";
import type { FormState } from "@/lib/form";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient, getOwnerId } from "@/lib/supabase/server";
import { LOGO_TOO_LARGE, MAX_LOGO_BYTES } from "@/lib/utils";

const text = (min: number, max: number) =>
  z
    .string()
    .trim()
    .refine((v) => {
      const length = [...v].length;
      return length >= min && length <= max;
    }, min ? `Use ${min} to ${max} characters.` : `Use at most ${max} characters.`)
    .refine((v) => !v.includes("\u0000"), "Remove invalid characters.");

const projectFields = z.object({ name: text(2, 60), description: text(0, 500) });
const projectId = z.uuid();

const SESSION = "Your session has expired. Log in again.";
const NOT_FOUND = "This project no longer exists.";

const str = (fd: FormData, key: string) => {
  const value = fd.get(key);
  return typeof value === "string" ? value : "";
};

export async function createProject(_: FormState, fd: FormData): Promise<FormState> {
  const values = { name: str(fd, "name"), description: str(fd, "description") };
  const parsed = projectFields.safeParse(values);
  if (!parsed.success) return { fields: zodFields(parsed.error), values };
  const ownerId = await getOwnerId();
  if (!ownerId) return { error: SESSION, values };

  const { secret, hash, lastFour } = generateApiSecret();
  try {
    const { data, error } = await createAdminClient().rpc("create_project", {
      p_owner_id: ownerId,
      p_name: parsed.data.name,
      p_description: parsed.data.description || null,
      p_api_key: generateApiKey(),
      p_secret_hash: hash,
      p_last_four: lastFour,
    });
    if (error) throw error;
    await setCurrentProject(data.id).catch(() => {}); // never lose the one-time secret over a cookie
    return { done: true, projectId: data.id, projectName: data.name, apiKey: data.api_key, secret };
  } catch (error) {
    console.error("create_project failed", (error as { code?: string }).code ?? "unknown");
    return { error: "We could not create the project. Nothing was saved. Try again.", values };
  }
}

export async function updateProject(_: FormState, fd: FormData): Promise<FormState> {
  const values = { name: str(fd, "name"), description: str(fd, "description") };
  const id = projectId.safeParse(str(fd, "id"));
  const parsed = projectFields.safeParse(values);
  if (!id.success) return { error: NOT_FOUND, values };
  if (!parsed.success) return { fields: zodFields(parsed.error), values };
  if (!(await getOwnerId())) return { error: SESSION, values };

  try {
    const { data, error } = await (await createClient())
      .from("projects")
      .update({ name: parsed.data.name, description: parsed.data.description || null })
      .eq("id", id.data)
      .select("id");
    if (error) throw error;
    if (!data.length) return { error: NOT_FOUND, values };
  } catch (error) {
    console.error("update project failed", (error as { code?: string }).code ?? "unknown");
    return { error: "We could not save your changes. Try again.", values };
  }
  refresh();
  return { done: true, values };
}

/** Saves the file in "logo", or removes the current logo if there is none. */
export async function setProjectLogo(fd: FormData): Promise<{ error?: string }> {
  const id = projectId.safeParse(str(fd, "id"));
  if (!id.success) return { error: NOT_FOUND };
  const file = fd.get("logo");
  let logo: { type: string; bytes: Uint8Array } | null = null;
  if (file instanceof File) {
    if (file.size > MAX_LOGO_BYTES) return { error: LOGO_TOO_LARGE };
    const ready = await readFile(file);
    if (!ready.ok || !ready.file.type.startsWith("image/")) return { error: "Use a PNG, JPEG, WebP or GIF image." };
    logo = ready.file;
  }
  if (!(await getOwnerId())) return { error: SESSION };

  try {
    // Read as the signed-in owner, so another account's project is never found.
    const { data: project, error: readError } = await (await createClient())
      .from("projects")
      .select("id, logo_path")
      .eq("id", id.data)
      .maybeSingle();
    if (readError) throw readError;
    if (!project) return { error: NOT_FOUND };

    const admin = createAdminClient();
    const path = logo && `${project.id}/${randomUUID()}`;
    if (logo && path) {
      const upload = await admin.storage.from("logos").upload(path, logo.bytes, { contentType: logo.type, cacheControl: "31536000" });
      if (upload.error) throw upload.error;
    }
    const { error } = await admin.from("projects").update({ logo_path: path }).eq("id", project.id);
    if (error) {
      if (path) await removeFiles([path], "logos");
      throw error;
    }
    if (project.logo_path) await removeFiles([project.logo_path], "logos");
  } catch (error) {
    console.error("set logo failed", (error as { code?: string }).code ?? "unknown");
    return { error: "We could not save the logo. Try again." };
  }
  refresh();
  return {};
}

export async function deleteProject(input: { projectId: string; confirm: string }): Promise<{ error?: string }> {
  const parsed = z.object({ projectId, confirm: z.string() }).safeParse(input);
  if (!parsed.success) return { error: NOT_FOUND };
  if (!(await getOwnerId())) return { error: SESSION };

  try {
    const supabase = await createClient();
    const { data: project, error: readError } = await supabase
      .from("projects")
      .select("name, logo_path")
      .eq("id", parsed.data.projectId)
      .maybeSingle();
    if (readError) throw readError;
    if (!project) return { error: NOT_FOUND };
    if (project.name !== parsed.data.confirm) return { error: "The name you typed does not match." };
    // Ownership is confirmed above; collect file paths before the cascade removes their rows.
    const files = await createAdminClient().from("ticket_attachments").select("path").like("path", `${parsed.data.projectId}/%`);
    if (files.error) throw files.error;
    const { data, error } = await supabase.from("projects").delete().eq("id", parsed.data.projectId).select("id");
    if (error) throw error;
    if (!data.length) return { error: NOT_FOUND };
    await removeFiles(files.data.map((f) => f.path));
    if (project.logo_path) await removeFiles([project.logo_path], "logos");
  } catch (error) {
    console.error("delete project failed", (error as { code?: string }).code ?? "unknown");
    return { error: "We could not delete the project. Nothing was deleted. Try again." };
  }
  return {};
}

export async function replaceSecret(input: {
  projectId: string;
  expireNow: boolean;
}): Promise<{ error: string } | { secret: string }> {
  const parsed = z.object({ projectId, expireNow: z.boolean() }).safeParse(input);
  if (!parsed.success) return { error: NOT_FOUND };
  const ownerId = await getOwnerId();
  if (!ownerId) return { error: SESSION };

  const { secret, hash, lastFour } = generateApiSecret();
  const { error } = await createAdminClient().rpc("replace_secret", {
    p_owner_id: ownerId,
    p_project_id: parsed.data.projectId,
    p_secret_hash: hash,
    p_last_four: lastFour,
    p_expire_old_now: parsed.data.expireNow,
  });
  if (error) {
    if (error.code === "P0002") return { error: NOT_FOUND };
    console.error("replace_secret failed", error.code ?? "unknown");
    return { error: "We could not replace the secret. Your current secret still works. Try again." };
  }
  return { secret };
}

export async function checkConnection(
  id: string,
): Promise<{ error: string } | { lastUsedAt: string | null; ticketId: string | null }> {
  const parsed = projectId.safeParse(id);
  if (!parsed.success || !(await getOwnerId())) return { error: SESSION };
  try {
    const supabase = await createClient();
    const { data: project, error: ownError } = await supabase.from("projects").select("id").eq("id", parsed.data).maybeSingle();
    if (ownError || !project) return { error: NOT_FOUND };
    const [secret, ticket] = await Promise.all([
      createAdminClient()
        .from("api_secrets")
        .select("last_used_at")
        .eq("project_id", project.id)
        .order("created_at", { ascending: false })
        .limit(1),
      supabase.from("tickets").select("id").eq("project_id", project.id).order("created_at", { ascending: false }).limit(1),
    ]);
    if (secret.error || ticket.error) throw secret.error ?? ticket.error;
    return { lastUsedAt: secret.data[0]?.last_used_at ?? null, ticketId: ticket.data[0]?.id ?? null };
  } catch {
    return { error: "Could not check right now." };
  }
}

export async function setNewTicketEmails(input: { projectId: string; on: boolean }): Promise<{ error?: string }> {
  const parsed = z.object({ projectId, on: z.boolean() }).safeParse(input);
  if (!parsed.success) return { error: NOT_FOUND };
  if (!(await getOwnerId())) return { error: SESSION };
  const { data, error } = await (await createClient())
    .from("projects")
    .update({ notify_new_tickets: parsed.data.on })
    .eq("id", parsed.data.projectId)
    .select("id");
  if (error) return { error: "We could not save this setting. Try again." };
  if (!data.length) return { error: NOT_FOUND };
  return {};
}
